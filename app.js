const SUPABASE_URL = 'https://vkafuvslrpwfevkfzxyg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZrYWZ1dnNscnB3ZmV2a2Z6eHlnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4MzkzOTAsImV4cCI6MjEwMjQxNTM5MH0.jTKSLHb5RaYbXlBEQgWpEntfzzvIBI6esSdNzm58nek';
const R2_WORKER_URL = 'https://repertorios-r2-api.kevinf652.workers.dev';

async function r2Fetch(url, options) {
    options = options || {};
    options.headers = Object.assign({}, options.headers);
    try {
        const { data } = await supabaseClient.auth.getSession();
        if (data && data.session && data.session.access_token) {
            options.headers['Authorization'] = 'Bearer ' + data.session.access_token;
        }
    } catch (e) {}
    return fetch(url, options);
}

// ============= AUTENTICACIÓN =============
const AUTH_EMAIL_DOMAIN = 'repertoriosrl.invalid';

// Convierte un username a la dirección interna que usa Supabase Auth por debajo.
// El usuario nunca ve ni escribe este correo, sigue usando su username normal.
function usernameToAuthEmail(username) {
    return String(username).trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') + '@' + AUTH_EMAIL_DOMAIN;
}

// Trae rol/nombre/apellido/username desde la tabla profiles a partir del uid de Auth
async function loadProfileByAuthUid(authUid) {
    const { data, error } = await supabaseClient.from('profiles').select('*').eq('id', authUid).single();
    if (error || !data) return null;
    return data;
}

//Extract a clean R2 key from any URL or path string
function extractR2Key(urlOrPath) {
    if (!urlOrPath) return '';
    try {
        let key = urlOrPath;
        if (urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://')) {
            key = new URL(urlOrPath).pathname;
        }
        if (key.startsWith('/')) key = key.substring(1);
        if (key.toLowerCase().startsWith('file/')) key = key.substring(5);
        return key;
    } catch (e) {
        let key = urlOrPath;
        if (key.startsWith('/')) key = key.substring(1);
        if (key.toLowerCase().startsWith('file/')) key = key.substring(5);
        return key;
    }
}
function getR2DeleteUrl(path) {
    if (!path) return '';
    // Si ya es una URL completa, extraer la ruta
    let cleanPath = path;
    if (path.includes('supabase.co')) {
        const match = path.match(/\/storage\/v1\/object\/public\/([^?]+)/);
        if (match) cleanPath = match[1];
    }
    
    // Dividir en carpeta y archivo
    const lastSlash = cleanPath.lastIndexOf('/');
    if (lastSlash === -1) {
        // No tiene carpeta, asumir "songs/"
        return R2_WORKER_URL + '/file/songs/' + encodeURIComponent(cleanPath);
    }
    
    const folder = cleanPath.substring(0, lastSlash);
    const filename = cleanPath.substring(lastSlash + 1);
    
    // Codificar solo el nombre del archivo, no la ruta
    return R2_WORKER_URL + '/file/' + folder + '/' + encodeURIComponent(filename);
}

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE_MAP = {
    'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3,
    'E': 4, 'Fb': 4, 'E#': 5, 'F': 5, 'F#': 6, 'Gb': 6,
    'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10,
    'B': 11, 'Cb': 11, 'B#': 0
};
const KEY_NAMES = ['C', 'C#/Db', 'D', 'D#/Eb', 'E', 'F', 'F#/Gb', 'G', 'G#/Ab', 'A', 'A#/Bb', 'B'];
const KEY_VALUES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d } catch { return d } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { } }
function genId() { return Date.now().toString(36) + Math.random().toString(36).substr(2, 9) }

function getAudioExtension(file) {
    const nameMatch = (file.name || '').match(/\.([a-zA-Z0-9]+)$/);
    if (nameMatch) {
        const ext = nameMatch[1].toLowerCase();
        if (['mp3', 'm4a', 'wav', 'aac', 'ogg', 'webm', 'caf', 'mp4', 'flac'].includes(ext)) return ext;
    }
    const typeMap = {
        'audio/mpeg': 'mp3',
        'audio/mp3': 'mp3',
        'audio/mp4': 'm4a',
        'audio/x-m4a': 'm4a',
        'audio/aac': 'aac',
        'audio/wav': 'wav',
        'audio/x-wav': 'wav',
        'audio/ogg': 'ogg',
        'audio/webm': 'webm',
        'audio/flac': 'flac'
    };
    if (file.type && typeMap[file.type]) return typeMap[file.type];
    return 'mp3';
}
let useFlats = load('cb_use_flats', false);

function dn(note) { if (!note) return ''; const idx = NOTE_MAP[note]; if (idx === undefined) return note; return useFlats ? FLATS[idx] : SHARPS[idx] }
function displayChord(c) { return c.replace(/([A-G][#b]?)/g, (match) => { const idx = NOTE_MAP[match]; if (idx === undefined) return match; return useFlats ? FLATS[idx] : SHARPS[idx] }) }
function toggleNotation() { useFlats = !useFlats; if (isOnline) save('cb_use_flats', useFlats); const btns = document.querySelectorAll('#notation-toggle,#lib-notation-toggle'); btns.forEach(b => b.innerHTML = useFlats ? '♭' : '#'); if (viewingRepId) { const r = repertorios.find(x => x.id === viewingRepId); const s = r?.canciones.find(x => x.id === viewingRepSongId); if (s) { repCurrentKey = dn(s.tono_original) } } if (viewingSongId) { const s = songs.find(x => x.id === viewingSongId); if (s && NOTE_MAP[s.currentKey] !== undefined) { s.currentKey = dn(s.currentKey); if (isOnline) save('cb_songs', songs) } } if (viewingRepId) renderRepSongLyrics(); if (viewingSongId) renderView(); renderLibrary() }
function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML }

// Parse filename: "Nombre - Artista - Tono - BPM" or simpler formats
function parseSongFilename(name) {
    const base = name.replace(/\.[^/.]+$/, '').replace(/[_]/g, ' ').trim();
    const KEY_RE = /^([A-Ga-g][#b]?m?m?[a-z0-9]*)$/;
    const BPM_RE = /^\d{2,3}$/;
    const parts = base.split(/\s*-\s*/).map(s => s.trim()).filter(Boolean);
    if (parts.length >= 4) {
        const bpm = parts[parts.length - 1];
        const key = parts[parts.length - 2];
        if (BPM_RE.test(bpm) && KEY_RE.test(key)) {
            return { title: parts.slice(0, parts.length - 2).join(' - '), artist: parts[parts.length - 3] || 'Desconocido', key: key.toUpperCase(), bpm: parseInt(bpm) };
        }
    }
    if (parts.length >= 3) {
        const key = parts[parts.length - 1];
        if (KEY_RE.test(key)) {
            return { title: parts.slice(0, parts.length - 1).join(' - '), artist: parts[parts.length - 2] || 'Desconocido', key: key.toUpperCase(), bpm: 0 };
        }
    }
    if (parts.length >= 2) {
        return { title: parts[0], artist: parts[1], key: '', bpm: 0 };
    }
    return { title: base || 'Sin título', artist: 'Desconocido', key: '', bpm: 0 };
}

let songs = load('cb_songs', []);
let lists = load('cb_lists', []);
let repertorios = load('cb_repertorios', []);
let repAdmin = false;
let userRole = 'usuario';
let viewingRepId = null;
let viewingRepSongId = null;
let repDay = 'domingo';
let libVocalMode = null;
let repShowChords = true;
let markModeActive = false;
let markModeSongId = null;
let markModeDay = null;
let markModeSurface = null;
let repCurrentKey = '';
let repTab = 'active';
let repHistoryMonth = '';
let repHistoryYear = '';
let editingSongId = null;
let viewingSongId = null;
let viewingListId = null;
let viewReturnTo = null;
let formTags = [];
let formKey = 'C';
let listNavIndex = 0;
let repSongNavIndex = 0;
let supabaseReady = false;
// Detección real de conexión (distinta de supabaseReady, que solo indica que el
// cliente de Supabase se construyó bien, no que haya internet en este momento).
let isOnline = navigator.onLine;
let supabaseClient = null;
let currentUser = null;
let syncInProgress = false;
let pendingSync = false;
let pendingSyncDeleteIds = [];
// Identifica para qué usuario se cargó la caché local. Evita que al cambiar
// de sesión una biblioteca anterior se interprete como la del nuevo usuario.
let songsCloudLoadedForUserId = null;
let addSongDefaultDia = 'ambos';
let addSongDirectMode = false;
let vocalEditorRepId = null;
let vocalEditorSongId = null;
let vocalEditorMode = 'add';
let vocalEditorContextDay = 'domingo';
let vocalEditorDay = 'ambos';
let vocalNotesCache = {};
let vocalNotesTimers = {};
let cloudSongPreviewCache = {};
let audioUploadSongId = null;
let audioUploadTipo = 'secuencia'; // 'secuencia' | 'cancion'
let viewAudioEl = null;
let viewAudioPlaying = false;
let viewAudioOrigEl = null;
let viewAudioOrigPlaying = false;
let repAudioEl = null;
let repAudioPlaying = false;
let repAudioOrigEl = null;
let repAudioOrigPlaying = false;
let vocalAudioPlayers = {};
let vocalAudioCurrentKey = null;
let vocalAudioInterval = null;
let vocalAudioUploadCoro = null;
let vocalAudioUploadRepId = null;
let vocalAudioUploadSongId = null;
let vocalAudioUploadSourceSongId = null;
let vocalAudioUploadDia = 'domingo';
let vocalAudioUploadPart = 'a';

function isSongInAnyRepertorio(songId) {
    if (!songId || !Array.isArray(repertorios)) return false;
    return repertorios.some(r => r.canciones && r.canciones.some(c => c.source_song_id === songId));
}

// La caché offline es exclusivamente de lectura. Para una canción normal,
// además de estar online, el usuario debe ser su creador estable (username).
// Las canciones antiguas sin createdById quedan reservadas a los roles globales.
function canEditSong(song) {
    if (!song || !isOnline) return false;
    const songId = song.sourceId || song.id;
    if (isAdmin() || isDMusicos() || isSubAdmin()) return true;
    if (!currentUser) return !song.createdById && !isSongInAnyRepertorio(songId);
    return !!song.createdById && song.createdById === currentUser.id && !isSongInAnyRepertorio(songId);
}

async function isSongAudioNeededElsewhere(songId) {
    if (!songId) return true;
    if (isSongInAnyRepertorio(songId)) return true;
    if (!supabaseReady) return true;
    try {
        const myId = currentUser ? currentUser.id : null;
        // Con songs/Biblioteca_general, "necesaria en otro lado" significa que
        // algún OTRO usuario todavía tiene esta canción enlazada en su biblioteca.
        const { data: matches, error } = await supabaseClient.from('Biblioteca_general').select('user_id').eq('song_id', songId).limit(1000);
        if (error || !matches) return true;
        return matches.some(m => !myId || m.user_id !== myId);
    } catch (e) { console.error('isSongAudioNeededElsewhere error:', e); return true }
}

// ============= NOTIFICATION SYSTEM =============
function showNotification(message, type) {
    const existing = document.querySelector('.floating-notification');
    if (existing) existing.remove();

    const div = document.createElement('div');
    div.className = 'floating-notification';
    div.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        padding: 12px 20px;
        border-radius: 12px;
        font-size: .85rem;
        font-weight: 500;
        z-index: 9999;
        animation: slideDown .3s ease;
        box-shadow: 0 10px 25px rgba(0,0,0,.3);
    `;

    if (type === 'success') {
        div.style.background = 'rgba(34,197,94,.9)';
        div.style.color = '#fff';
    } else if (type === 'info') {
        div.style.background = 'rgba(59,130,246,.94)';
        div.style.color = '#fff';
    } else {
        div.style.background = 'rgba(248,113,113,.9)';
        div.style.color = '#fff';
    }

    div.textContent = message;
    document.body.appendChild(div);

    setTimeout(() => {
        div.style.opacity = '0';
        div.style.transition = 'opacity .3s';
        setTimeout(() => div.remove(), 300);
    }, 3000);
}

function showNotif(id, msg, type) {
    const n = document.getElementById(id);
    n.innerHTML = '<div class="notification notification-' + type + '">' + (type === 'success' ? '✓' : '✕') + ' ' + msg + '</div>';
    setTimeout(() => { n.innerHTML = '' }, 3000);
}

// ============= IMPORT CONFIRM MODAL =============
function showCloudSongPreviewModal(songId, sharedItemId) {
    const preview = cloudSongPreviewCache[songId];
    if (!preview) { alert('Aún no se pudo obtener el contenido de esta canción.'); return }
    const alreadyInLibrary = songs.some(song => (song.sourceId || song.id) === songId);
    const safeSongId = String(songId).replace(/'/g, "\\'");
    const safeShareId = sharedItemId ? String(sharedItemId).replace(/'/g, "\\'") : '';
    const libraryAction = alreadyInLibrary
        ? '<button class="btn btn-zinc" style="width:100%;opacity:.75" disabled>Ya está en mi biblioteca</button>'
        : sharedItemId
            ? '<button class="btn btn-amber" style="width:100%" onclick="acceptSharedSongFromPreview(\'' + safeShareId + '\',\'' + safeSongId + '\')">Añadir a mi biblioteca</button>'
            : '<button class="btn btn-amber" style="width:100%" onclick="addCloudSongToLibraryFromList(\'\',\'' + safeSongId + '\');document.getElementById(\'cloud-preview-modal\').remove()">Añadir a mi biblioteca</button>';
    const old = document.getElementById('cloud-preview-modal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'cloud-preview-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:9999;display:flex;align-items:flex-end;justify-content:center';
    // Mismo formateo de acordes/secciones que usa la vista normal de canción
    // (chords resaltados, secciones entre paréntesis marcadas), solo que aquí
    // sin transposición ni notas vocales, por ser una vista previa de solo lectura.
    const lyricsHtml = (preview.lyrics || '').split('\n').map(line => {
        if (/\[[^\]]+\]/.test(line)) {
            let h = '<div class="lyrics-line">' + line.replace(/\[([^\]]+)\]/g, (m, p1) => '<span class="chord">' + displayChord(p1) + '</span>');
            h = h.replace(/\(([^)]+)\)/g, '<span class="lyrics-section">$1</span>');
            h = h.replace(/\s*\{\d+\}/g, '');
            return h + '</div>'
        }
        if (/\([^)]+\)/.test(line)) {
            const dl = line.replace(/\s*\{\d+\}/g, '');
            return '<div class="lyrics-line">' + dl.replace(/\(([^)]+)\)/g, '<span class="lyrics-section">$1</span>') + '</div>'
        }
        return '<div class="lyrics-line">' + (line || '&nbsp;') + '</div>'
    }).join('');
    modal.innerHTML = '<div style="background:#18181b;border-radius:16px 16px 0 0;max-height:85vh;width:100%;max-width:560px;overflow-y:auto;padding:18px 18px 20px">'
        + '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:4px;gap:10px">'
        + '<div style="min-width:0"><div style="font-size:1.05rem;font-weight:700;color:#fff">' + esc(preview.title || 'Sin título') + '</div>'
        + '<div style="font-size:.8rem;color:#a1a1aa">' + esc(preview.artist || 'Desconocido') + (preview.createdBy ? ' · Creado por ' + esc(preview.createdBy) : '') + '</div></div>'
        + '<button onclick="document.getElementById(\'cloud-preview-modal\').remove()" style="background:none;border:none;color:#a1a1aa;font-size:1.4rem;line-height:1;padding:4px;flex-shrink:0">×</button></div>'
        + '<div style="display:flex;gap:8px;margin:6px 0 12px;flex-wrap:wrap">' + (preview.originalKey ? '<span class="tag tag-key">' + dn(preview.originalKey) + '</span>' : '') + (preview.tempo ? '<span class="tag tag-zinc">' + preview.tempo + ' BPM</span>' : '') + (preview.compas ? '<span class="tag tag-zinc">' + esc(preview.compas) + '</span>' : '') + '</div>'
        + '<div style="font-size:.65rem;color:#71717a;margin-bottom:10px">👁 Vista previa — ' + (alreadyInLibrary ? 'esta canción ya está en tu biblioteca' : 'esta canción aún no está en tu biblioteca') + '</div>'
        + '<div class="lyrics-container" style="margin-bottom:18px">' + (lyricsHtml || '<div class="lyrics-line">(Sin letra)</div>') + '</div>'
        + libraryAction
        + '</div>';
    document.body.appendChild(modal);
}

async function acceptSharedSongFromPreview(sharedItemId, songId) {
    await addCloudSongToLibraryFromList('', songId);
    if (typeof markSharedItemAccepted === 'function') await markSharedItemAccepted(sharedItemId);
    const modal = document.getElementById('cloud-preview-modal');
    if (modal) modal.remove();
    showNotification('Canción añadida a tu biblioteca.', 'success');
}

function createOrMergeList(listData, fileSongs, pendingOnly = false) {
    if (blockIfOffline()) return false;
    const allSongIds = fileSongs.map(s => s.id || genId());
    const existingList = lists.find(l => l.name === listData.name);

    // El JSON solo contiene IDs. Las vistas previas de canciones que aún no
    // estén en la biblioteca se consultan después directamente desde songs.

    if (existingList) {
        const newIds = allSongIds.filter(id => !existingList.songIds.includes(id));
        existingList.songIds = [...existingList.songIds, ...newIds];
        existingList.updatedAt = Date.now();
        if (newIds.length > 0) {
            showNotification(`📋 Lista "${listData.name}" actualizada (+${newIds.length} canciones)`, 'success');
        }
    } else {
        lists.unshift({
            id: genId(),
            name: listData.name || 'Lista importada',
            description: listData.description || '',
            songIds: allSongIds,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            pendingImport: pendingOnly ? true : false
        });
        showNotification(`📋 Lista "${listData.name}" creada (${allSongIds.length} canciones)`, 'success');
    }

    save('cb_lists', lists);
}

// ============= FUNCIONES DE TRANSPOSICIÓN Y UTILIDADES =============
function transposeChord(chord, semitones) {
    return chord.replace(/([A-G][#b]?)/g, (match) => {
        const idx = NOTE_MAP[match];
        if (idx === undefined) return match;
        const newIdx = (idx + semitones + 1200) % 12;
        return useFlats ? FLATS[newIdx] : SHARPS[newIdx];
    });
}

function transposeLine(line, semitones) {
    return line.replace(/\[([^\]]+)\]/g, (_, chord) => '[' + transposeChord(chord, semitones) + ']');
}

function getS(fromKey, toKey) {
    const fi = NOTE_MAP[fromKey];
    const ti = NOTE_MAP[toKey];
    if (fi === undefined || ti === undefined) return 0;
    return (ti - fi + 12) % 12;
}

function detectKey(ly) {
    const c = {};
    let m;
    const r = /\[([^\]]+)\]/g;
    while ((m = r.exec(ly)) !== null) {
        const rm = m[1].match(/^([A-G][#b]?)/);
        if (rm) {
            const k = rm[1];
            c[k] = (c[k] || 0) + 1;
        }
    }
    let mx = 0,
        dk = 'C';
    for (const [k, v] of Object.entries(c)) {
        if (v > mx) { mx = v;
            dk = k }
    }
    return dk;
}

function formatTime(s) {
    if (!s || isNaN(s)) return '0:00';
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return m + ':' + (sec < 10 ? '0' : '') + sec;
}

function normalizeVocalAudioUrl(url) {
    if (!url) return url;
    const supabasePattern = /^(https?:\/\/[^\/]+\/storage\/v1\/object\/public\/)([^\/]+)\/(.+)$/;
    const match = url.match(supabasePattern);
    if (match) {
        const base = match[1],
            bucket = match[2],
            path = match[3];
        if (path.startsWith(bucket + '/')) {
            return base + bucket + '/' + path.substring(bucket.length + 1);
        }
        return url;
    }
    return url;
}

// ============= SUPABASE INIT =============
function initializeSupabaseClient() {
    if (supabaseReady && supabaseClient) return true;
    try {
        if (window.supabase && window.supabase.createClient) {
            supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            supabaseReady = true;
            console.log('Supabase connected');
        }
    } catch (e) { console.error('Supabase init error:', e) }
    return supabaseReady;
}
initializeSupabaseClient();

// ============= CONEXIÓN REAL (online/offline) =============
// Mensaje único reutilizado por todos los módulos (social.js, help.js, notifications.js)
// antes de intentar guardar algo. Ver/escuchar sigue funcionando sin conexión; editar no.
function blockIfOffline() {
    if (isOnline) return false;
    if (typeof showNotification === 'function') {
        showNotification('No puedes guardar cambios sin conexión. Intenta de nuevo cuando vuelvas a estar en línea.', 'error');
    } else {
        alert('No puedes guardar cambios sin conexión. Intenta de nuevo cuando vuelvas a estar en línea.');
    }
    return true;
}

function updateOnlineStatus(online) {
    const wasOffline = !isOnline;
    isOnline = online;
    if (online && wasOffline) serverState = 'checking';
    showConnectionStatus();
    if (typeof updateUserUI === 'function') updateUserUI(); // oculta/muestra botones de editar según corresponda
    // Refresca lo que esté visible ahora mismo para que los botones aparezcan/desaparezcan en vivo
    const activeId = (document.querySelector('.page.active') || {}).id;
    if (activeId === 'page-repertorios') renderRepertorios();
    else if (activeId === 'page-repertorio') renderRepertorioView();
    else if (activeId === 'page-rep-song') renderRepSongView();
    if (online && wasOffline) {
        // Como offline no acepta cambios, al volver la conexión se puede
        // reemplazar la caché por el estado actual de la nube, incluso si es [].
        loadSongsFromCloud().then(cloudSongs => {
            if (cloudSongs !== null) { songs = cloudSongs; save('cb_songs', songs); renderLibrary() }
        }).catch(() => {});
        loadRepertorios().then(() => {
            if (activeId === 'page-repertorios') renderRepertorios();
            else if (activeId === 'page-repertorio') renderRepertorioView();
            else if (activeId === 'page-rep-song') renderRepSongLyrics();
        }).catch(() => {});
        if (typeof verifyCurrentUserRole === 'function') verifyCurrentUserRole();
    }
}
window.addEventListener('online', () => updateOnlineStatus(true));
window.addEventListener('offline', () => updateOnlineStatus(false));

// ============= CLOUD SYNC FUNCTIONS =============
function updateSyncStatus(status) {
    const indicator = document.getElementById('sync-indicator');
    if (!indicator) return;
    switch (status) {
        case 'syncing':
        case 'loading':
            indicator.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" class="spin"><path d="M21 12a9 9 0 11-6.219-8.56"/></svg>';
            indicator.title = status === 'syncing' ? 'Sincronizando...' : 'Cargando desde la nube...';
            break;
        case 'synced':
            indicator.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2"><polyline points="20,6 9,17 4,12"/></svg>';
            indicator.title = 'Sincronizado con la nube';
            break;
        case 'error':
            indicator.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
            indicator.title = 'Error de sincronización';
            break;
        default:
            indicator.innerHTML = '';
    }
}

// syncSongsToCloud() se sigue llamando desde todos los mismos sitios que antes
// (después de tocar el array local `songs`), pero por dentro ahora escribe en
// dos tablas separadas en vez de duplicar el JSON completo por usuario:
//   1) songs: primero se publica el CONTENIDO real de la canción (letra,
//      audio, tono original...) solo para las canciones que este usuario puede
//      editar (propias y no enlazadas a un repertorio, o cualquiera si es
//      admin/SubAdmin/D_Musicos).
//   2) Biblioteca_general: después se sincronizan los enlaces (user_id +
//      song_id + tono personal) del usuario actual. La sincronización normal
//      nunca elimina enlaces remotos aunque falten en la caché local; solo las
//      acciones explícitas de "Eliminar de mi biblioteca" pasan
//      allowLinkDeletes:true después de la confirmación del usuario. Así se
//      respeta la FK hacia songs y nunca se pierde una biblioteca por una
//      carga local incompleta.
async function syncSongsToCloud(options) {
    options = options || {};
    if (!isOnline) return;
    const allowLinkDeletes = options.allowLinkDeletes === true;
    const requestedDeleteIds = new Set((options.deleteSongIds || []).filter(Boolean));
    if (!currentUser || !supabaseReady) return;
    if (syncInProgress) {
        pendingSync = true;
        if (allowLinkDeletes) {
            pendingSyncDeleteIds = [...new Set([...pendingSyncDeleteIds, ...requestedDeleteIds])];
        }
        return;
    }
    syncInProgress = true;
    updateSyncStatus('syncing');
    try {
        const localSongs = load('cb_songs', []);

        // Primero se publica el contenido en songs. Biblioteca_general tiene
        // una FK hacia songs, por lo que hacerlo al revés provocaba un 409 al
        // crear una canción nueva: el enlace intentaba llegar antes que su
        // fila padre.
        // No se vuelve a publicar contenido ajeno solo por tenerlo en la
        // biblioteca. La RLS aplica la misma regla en el servidor.
        const editable = localSongs.filter(song => canEditSong(song) && song.needsCloudSync === true);
        const publishedSongIds = new Set();
        for (const song of editable) {
            const sid = song.sourceId || song.id;
            const audioUrl = song.audio_url ? normalizeVocalAudioUrl(song.audio_url) : null;
            const audioOriginalUrl = song.audio_original_url ? normalizeVocalAudioUrl(song.audio_original_url) : null;
            const { error } = await supabaseClient.from('songs').upsert({
                id: sid,
                title: song.title,
                artist: song.artist,
                lyrics: song.lyrics || '',
                original_key: song.originalKey,
                tempo: song.tempo || 0,
                compas: song.compas || '',
                audio_url: audioUrl,
                audio_original_url: audioOriginalUrl,
                created_by: song.createdBy || '',
                created_by_id: song.createdById || null,
                modified_by: song.modifiedBy || '',
                created_at: song.createdAt || Date.now(),
                updated_at: song.updatedAt || Date.now()
            }, { onConflict: 'id' });
            if (error) throw error;
            publishedSongIds.add(sid);
            registerSectionsFromLyrics(song.lyrics);
        }

        if (publishedSongIds.size > 0) {
            songs.forEach(song => {
                const sid = song.sourceId || song.id;
                if (publishedSongIds.has(sid)) delete song.needsCloudSync;
            });
            save('cb_songs', songs);
        }

        // Enlaces de biblioteca (Biblioteca_general): se comparan contra lo
        // que ya hay en la nube y solo se insertan/actualizan/borran las
        // diferencias. Los nuevos enlaces usan upsert para que una carrera
        // entre pestañas no vuelva a producir un 409 por la PK compuesta.
        const { data: cloudLinks, error: readErr } = await supabaseClient.from('Biblioteca_general').select('song_id,current_key').eq('user_id', currentUser.id);
        if (readErr) throw readErr;
        const cloudMap = new Map((cloudLinks || []).map(l => [l.song_id, l.current_key]));

        // Map por song_id: si el array local tuviera un id repetido, aquí se
        // deduplica y se conserva el último tono personal.
        const localMap = new Map();
        localSongs.forEach(song => {
            const sid = song.sourceId || song.id;
            if (!sid) return;
            const ck = (song.currentKey && song.currentKey !== song.originalKey) ? song.currentKey : null;
            localMap.set(sid, ck);
        });

        const existingSongIds = new Set();
        if (localMap.size > 0) {
            const { data: parentRows, error: parentErr } = await supabaseClient.from('songs').select('id').in('id', [...localMap.keys()]);
            if (parentErr) throw parentErr;
            (parentRows || []).forEach(row => existingSongIds.add(row.id));
        }
        const missingParentIds = [...localMap.keys()].filter(sid => !existingSongIds.has(sid));
        if (missingParentIds.length > 0) {
            throw new Error('No se pudo confirmar en songs: ' + missingParentIds.join(', ') + '. No se modificó Biblioteca_general.');
        }

        const desiredLinks = [], toUpdate = [], toDeleteIds = [];
        for (const [sid, ck] of localMap) {
            if (!cloudMap.has(sid)) desiredLinks.push({ user_id: currentUser.id, song_id: sid, current_key: ck });
            else if (cloudMap.get(sid) !== ck) toUpdate.push({ song_id: sid, current_key: ck });
        }
        if (allowLinkDeletes) {
            for (const sid of requestedDeleteIds) {
                if (cloudMap.has(sid) && !localMap.has(sid)) toDeleteIds.push(sid);
            }
        }

        for (let i = 0; i < desiredLinks.length; i += 50) {
            const batch = desiredLinks.slice(i, i + 50);
            const { error } = await supabaseClient.from('Biblioteca_general').upsert(batch, { onConflict: 'user_id,song_id' });
            if (error) throw error;
        }
        for (const u of toUpdate) {
            const { error } = await supabaseClient.from('Biblioteca_general').update({ current_key: u.current_key }).eq('user_id', currentUser.id).eq('song_id', u.song_id);
            if (error) throw error;
        }
        if (allowLinkDeletes && toDeleteIds.length > 0) {
            const { error } = await supabaseClient.from('Biblioteca_general').delete().eq('user_id', currentUser.id).in('song_id', toDeleteIds);
            if (error) throw error;
        }

        songsCloudLoadedForUserId = currentUser.id;
        localStorage.setItem('cb_songs_owner', currentUser.id);
        const rerunDeleteIds = pendingSyncDeleteIds;
        syncInProgress = false;
        pendingSync = false;
        pendingSyncDeleteIds = [];
        updateSyncStatus('synced');
        if (rerunDeleteIds.length > 0) syncSongsToCloud({ allowLinkDeletes: true, deleteSongIds: rerunDeleteIds });
    } catch (e) {
        console.error('Error syncing to cloud:', e);
        syncInProgress = false;
        pendingSync = true;
        pendingSyncDeleteIds = [];
        updateSyncStatus('error');
        if (e.code === '23503' || (e.message && e.message.includes('No se pudo confirmar en songs'))) {
            showNotification('No se pudo sincronizar: la canción no está confirmada en songs.', 'error');
        }
        if (e.code === '42501' || (e.message && e.message.includes('row-level security'))) {
            console.error('⚠️ Error de RLS al sincronizar songs/Biblioteca_general.');
        }
    }
}

// loadSongsFromCloud() conserva el mismo contrato de siempre (devuelve el array
// de canciones o null, y guarda en 'cb_songs'), pero ahora arma cada canción
// juntando songs (contenido compartido) + Biblioteca_general (tono personal).
async function loadSongsFromCloud() {
    if (!currentUser || !supabaseReady || !isOnline) return null;
    updateSyncStatus('loading');
    try {
        const { data: links, error: linkErr } = await supabaseClient.from('Biblioteca_general').select('song_id,current_key').eq('user_id', currentUser.id).limit(10000);
        if (linkErr) throw linkErr;
        if (!links || links.length === 0) {
            // Cero enlaces es un estado válido y distinto de un error de red.
            // Se devuelve [] para esta sesión, pero nunca se sobrescribe la
            // copia local: una respuesta vacía no debe destruir el respaldo
            // guardado en el navegador.
            songsCloudLoadedForUserId = currentUser.id;
            localStorage.setItem('cb_songs_owner', currentUser.id);
            updateSyncStatus('synced');
            setServerState('ok');
            return [];
        }

        const songIds = links.map(l => l.song_id);
        const { data: songRows, error: songErr } = await supabaseClient.from('songs').select('*').in('id', songIds);
        if (songErr) throw songErr;
        if (!songRows || songRows.length !== songIds.length) {
            throw new Error('La biblioteca contiene enlaces sin canción correspondiente; no se reemplazó la caché local.');
        }

        const ckMap = {};
        links.forEach(l => { ckMap[l.song_id] = l.current_key });

        const cloudSongs = (songRows || []).map(r => {
            const ck = ckMap[r.id];
            return {
                id: r.id,
                sourceId: r.id,
                title: r.title,
                artist: r.artist,
                lyrics: r.lyrics || '',
                originalKey: r.original_key,
                currentKey: ck || r.original_key,
                tempo: r.tempo || 0,
                compas: r.compas || '',
                audio_url: r.audio_url ? normalizeVocalAudioUrl(r.audio_url) : null,
                audio_original_url: r.audio_original_url ? normalizeVocalAudioUrl(r.audio_original_url) : null,
                tags: [],
                createdAt: r.created_at,
                updatedAt: r.updated_at,
                createdBy: r.created_by || '',
                createdById: r.created_by_id || '',
                modifiedBy: r.modified_by || ''
            };
        });
        save('cb_songs', cloudSongs);
        songsCloudLoadedForUserId = currentUser.id;
        localStorage.setItem('cb_songs_owner', currentUser.id);
        updateSyncStatus('synced');
        setServerState('ok');
        return cloudSongs;
    } catch (e) {
        console.error('Error loading from cloud:', e);
        updateSyncStatus('error');
        setServerState('error');
        return null;
    }
}

// ============= PRESENCIA ("en línea") =============
// Este canal solo expone tipos y claves opacas. No se envía username, UUID de
// Auth ni otro identificador legible al navegador de un invitado. Admin puede
// comparar las claves opacas con los usuarios que ya cargó desde la base.
// El sufijo v2 evita que clientes antiguos, que usaban usernames como clave,
// compartan estado con esta versión durante una actualización gradual.
// Presence no escribe en la base de datos: viaja por WebSocket.
const PRESENCE_CHANNEL_NAME = 'presencia-usuarios-v2';
let onlineUserIds = new Set(); // contiene hashes opacos, no usernames
let onlineRegisteredCount = 0;
let _presenceChannel = null;
let _presenceIdentityKey = null;

// Este valor no es un secreto (el JavaScript es público); solo evita exponer el
// username directamente en el estado de Presence.
const PUBLIC_PRESENCE_SALT = 'repertorios-rl-public-presence-v1';
function hashPublicPresenceId(value) {
    const text = PUBLIC_PRESENCE_SALT + '|' + String(value || '');
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ code, 16777619);
        h2 = Math.imul(h2 ^ (code + i), 2246822519);
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

function getCurrentPresenceIdentity() {
    if (currentUser && currentUser.id) {
        // Recuperar el UUID de invitado previo si existía en el dispositivo
        const previousGuestUuid = localStorage.getItem('guest_uuid') || null;
        
        return { 
            key: 'user:' + hashPublicPresenceId(currentUser.id), 
            kind: 'user',
            username: currentUser.username || currentUser.email || null,
            name: currentUser.name || currentUser.full_name || null,
            previousGuestHash: previousGuestUuid ? hashPublicPresenceId(previousGuestUuid) : null
        };
    }
    
    if (typeof getOrCreateGuestUuid !== 'function') return null;
    
    const guestId = getOrCreateGuestUuid();
    return { 
        key: 'guest:' + hashPublicPresenceId(guestId), 
        kind: 'guest',
        guestIdHash: hashPublicPresenceId(guestId)
    };
}

function updatePresenceSets(state) {
    const users = new Set();
    const guests = new Set();
    
    Object.keys(state || {}).forEach(function(key) {
        const presences = state[key]; // Arreglo con los objetos enviados en track()
        
        if (key.indexOf('user:') === 0) {
            const userHash = key.substring(5);
            users.add(userHash);
            
            // Si el usuario registrado tiene un hash de invitado previo
            if (Array.isArray(presences) && presences.length > 0) {
                const data = presences[0];
                if (data.previousGuestHash) {
                    console.log(`El invitado ${data.previousGuestHash} ahora es el usuario registrado: ${data.username}`);
                }
            }
        } else if (key.indexOf('guest:') === 0) {
            guests.add(key.substring(6));
        }
    });

    onlineUserIds = users;
    onlineRegisteredCount = users.size;
    if (typeof guestOnlineIds !== 'undefined') guestOnlineIds = guests;
    
    showConnectionStatus();
    if (typeof refreshAdminOnlineIndicators === 'function') refreshAdminOnlineIndicators();
    if (typeof refreshAdminGuestOnlineIndicators === 'function') refreshAdminGuestOnlineIndicators();
}

async function setupPresenceChannel() {
    if (!supabaseReady || !supabaseClient) return;
    
    const identity = getCurrentPresenceIdentity();
    if (!identity) return;
    
    // Si la identidad no ha cambiado y el canal está activo, no hacemos nada.
    if (_presenceChannel && _presenceIdentityKey === identity.key) return;

    // 1. LIMPIEZA CORRECTA: Desasociar el rastreo previo antes de remover el canal
    if (_presenceChannel) {
        try {
            await _presenceChannel.untrack();
        } catch (e) {
            console.warn("Error al hacer untrack del canal previo:", e);
        }
        supabaseClient.removeChannel(_presenceChannel);
        _presenceChannel = null;
    }

    // 2. Reiniciar los estados de memoria local
    _presenceIdentityKey = identity.key;
    onlineUserIds = new Set();
    onlineRegisteredCount = 0;
    if (typeof guestOnlineIds !== 'undefined') guestOnlineIds = new Set();

    // 3. Crear el nuevo canal con la nueva identidad
    const channel = supabaseClient.channel(PRESENCE_CHANNEL_NAME, {
        config: { presence: { key: identity.key } }
    });
    
    _presenceChannel = channel;

    channel
        .on('presence', { event: 'sync' }, function() {
            updatePresenceSets(channel.presenceState());
        })
        .subscribe(async function(status, err) {
            if (status === 'SUBSCRIBED') {
                setServerState('ok');
    		await channel.track({
       	   	 kind: identity.kind,
        	 username: identity.username || null,
        	 name: identity.name || null,
       		 previousGuestHash: identity.previousGuestHash || null, // Relaciona el hash del invitado con el usuario
       		 at: Date.now()
   		});
	} else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                console.warn("Fallo de conexión en canal de presencia. Estado:", status);
                setServerState('error');
            }
        });
}

// ============= REALTIME SUBSCRIPTIONS =============
let _userSongsChannelActive = false;
let _songsContentChannelActive = false;
let _userRoleChannelActive = false;
let _vocalNotesChannelActive = false;
let _repertoriosChannelActive = false;
let _cancionesRepChannelActive = false;
function setupRealtimeSubscriptions() {
    if (!supabaseReady || !supabaseClient) return;
    console.log('Setting up Supabase Realtime subscriptions...');

    if (!_vocalNotesChannelActive) {
        _vocalNotesChannelActive = true;
        supabaseClient.channel('vocal-notes-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'vocal_notes' }, function(payload) {
                console.log('Realtime vocal_notes change:', payload.eventType);
                vocalNotesCache = {};
                if (viewingSongId) renderView();
                if (viewingRepSongId) renderRepSongLyrics();
            })
            .subscribe();
    }

    if (!_repertoriosChannelActive) {
        _repertoriosChannelActive = true;
        supabaseClient.channel('repertorios-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'repertorios' }, function(payload) {
                console.log('Realtime repertorios change:', payload.eventType);
                loadRepertorios().then(function() {
                    if (document.getElementById('page-repertorios')?.classList.contains('active')) renderRepertorios();
                    if (document.getElementById('page-repertorio')?.classList.contains('active')) renderRepertorioView();
                    if (document.getElementById('page-rep-song')?.classList.contains('active')) renderRepSongLyrics();
                });
            })
            .subscribe();
    }

    if (!_cancionesRepChannelActive) {
        _cancionesRepChannelActive = true;
        supabaseClient.channel('canciones-rep-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'canciones_repertorio' }, function(payload) {
                console.log('Realtime canciones_repertorio change:', payload.eventType);
                loadRepertorios().then(function() {
                    if (document.getElementById('page-repertorios')?.classList.contains('active')) renderRepertorios();
                    if (document.getElementById('page-repertorio')?.classList.contains('active')) renderRepertorioView();
                });
            })
            .subscribe();
    }

    // Refresca la biblioteca personal cuando otra persona (o el propio usuario
    // desde otro dispositivo) edita una canción que también tienes guardada —
    // sin esto, solo se veía al recargar la página o volver a iniciar sesión.
    if (currentUser && currentUser.id && !_userSongsChannelActive) {
        _userSongsChannelActive = true;
        supabaseClient.channel('user-songs-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'Biblioteca_general', filter: 'user_id=eq.' + currentUser.id }, function(payload) {
                console.log('Realtime Biblioteca_general change:', payload.eventType);
                loadSongsFromCloud().then(function(cloudSongs) {
                    if (cloudSongs) {
                        songs = cloudSongs;
                        if (document.getElementById('page-library')?.classList.contains('active')) renderLibrary();
                        if (viewingSongId) renderView();
                    }
                });
            })
            .subscribe();
    }

    // Con songs compartida, un cambio de contenido (letra, audio, tono) hecho
    // por admin/SubAdmin/D_Musicos ya no llega por 'user-songs-changes' (esa
    // solo avisa cuando cambian TUS enlaces). Se escucha 'songs' completa y se
    // filtra en el cliente si la canción tocada está en tu biblioteca actual.
    if (!_songsContentChannelActive) {
        _songsContentChannelActive = true;
        supabaseClient.channel('songs-content-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'songs' }, function(payload) {
                const changedId = (payload.new && payload.new.id) || (payload.old && payload.old.id);
                if (!changedId || !Array.isArray(songs) || !songs.some(s => s.id === changedId)) return;
                console.log('Realtime songs change (canción en tu biblioteca):', changedId);
                loadSongsFromCloud().then(function(cloudSongs) {
                    if (cloudSongs) {
                        songs = cloudSongs;
                        if (document.getElementById('page-library')?.classList.contains('active')) renderLibrary();
                        if (viewingSongId) renderView();
                    }
                });
            })
            .subscribe();
    }

    // Para que un cambio de rol hecho por Admin se aplique sin que el usuario
    // tenga que cerrar sesión, se escucha su propia fila en profiles. Si no se
    // puede recuperar el UUID de Auth, se conserva el rol local.
    if (currentUser && currentUser.id && !_userRoleChannelActive) {
        const roleUserId = currentUser.id;
        const subscribeToRoleChanges = function(roleTable, roleFilterId) {
            if (!roleFilterId || !currentUser || currentUser.id !== roleUserId || _userRoleChannelActive) return;
            _userRoleChannelActive = true;
            supabaseClient.channel('user-role-changes')
                .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: roleTable, filter: 'id=eq.' + roleFilterId }, function(payload) {
                    const newRole = payload.new && payload.new.role;
                    if (!newRole || newRole === userRole) return;
                    console.log('Realtime role change:', userRole, '->', newRole);
                    userRole = newRole;
                    currentUser.role = newRole;
                    repAdmin = (userRole === 'admin' || userRole === 'SubAdmin');
                    localStorage.setItem('rl_current_user', JSON.stringify(currentUser));
                    updateUserUI();
                    showNotification('Tu rol fue actualizado', 'success');
                    const activeId = (document.querySelector('.page.active') || {}).id;
                    if (activeId === 'page-library') renderLibrary();
                    else if (activeId === 'page-repertorios') renderRepertorios();
                    else if (activeId === 'page-repertorio') renderRepertorioView();
                    else if (activeId === 'page-rep-song') renderRepSongView();
                })
                .subscribe();
        };

        getCurrentAuthUid().then(authUid => subscribeToRoleChanges('profiles', authUid));
    }

    console.log('Realtime subscriptions active');
}

setTimeout(function() { setupRealtimeSubscriptions(); setupPresenceChannel(); }, 2000);

// ============= AUTH SYSTEM =============
function isAdmin() { return userRole === 'admin' }
function isDMusicos() { return userRole === 'D_Musicos' }
function isDVoces() { return userRole === 'D_Voces' }
function isSubAdmin() { return userRole === 'SubAdmin' }
function canEditRepSongs() { return isOnline && (isAdmin() || isDMusicos() || isSubAdmin()) }
function canEditVocals() { return isOnline && (isAdmin() || isDVoces() || isSubAdmin()) }
function canUploadAudio() { return isOnline && (isAdmin() || isSubAdmin()) }
function canManageReps() { return isOnline && (isAdmin() || isSubAdmin()) }

async function getCurrentAuthUid() {
    if (!supabaseClient || !currentUser) return null;
    if (currentUser._authUid) return currentUser._authUid;

    const localUsername = String(currentUser.id || '').toLowerCase();
    if (!localUsername) return null;
    try {
        const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
        const authUid = sessionData && sessionData.session && sessionData.session.user
            ? sessionData.session.user.id
            : null;
        if (sessionError || !authUid) return null;

        // No asociar por accidente una sesión de Auth con otra cuenta local.
        const { data: profile, error: profileError } = await supabaseClient
            .from('profiles').select('username').eq('id', authUid).single();
        if (profileError || !profile || String(profile.username || '').toLowerCase() !== localUsername) return null;
        if (!currentUser || String(currentUser.id || '').toLowerCase() !== localUsername) return null;

        currentUser._authUid = authUid;
        localStorage.setItem('rl_current_user', JSON.stringify(currentUser));
        return authUid;
    } catch (e) {
        console.warn('No se pudo recuperar el UUID de Auth; se conserva el perfil local:', e.message);
        return null;
    }
}

// Verificación puntual del rol real en profiles. Si falta el UUID de Auth,
// se conserva el rol local sin consultar otra fuente.
async function verifyCurrentUserRole() {
    if (!currentUser || !currentUser.id || !supabaseReady) return;
    try {
        let freshRole;
        const authUid = await getCurrentAuthUid();
        if (!authUid) return;
        const { data, error } = await supabaseClient.from('profiles').select('role').eq('id', authUid).single();
        if (error || !data) return;
        freshRole = data.role || 'usuario';
        if (freshRole === userRole) return;
        console.log('Rol actualizado al cargar la app:', userRole, '->', freshRole);
        userRole = freshRole;
        currentUser.role = freshRole;
        repAdmin = (userRole === 'admin' || userRole === 'SubAdmin');
        localStorage.setItem('rl_current_user', JSON.stringify(currentUser));
        updateUserUI();
        const activeId = (document.querySelector('.page.active') || {}).id;
        if (activeId === 'page-library') renderLibrary();
        else if (activeId === 'page-repertorios') renderRepertorios();
        else if (activeId === 'page-repertorio') renderRepertorioView();
        else if (activeId === 'page-rep-song') renderRepSongView();
    } catch (e) { console.error('verifyCurrentUserRole error:', e) }
}


// ============= VERIFICACIÓN REAL DE SESIÓN =============
// La app es offline-first: mantiene al usuario "dentro" con el dato local aunque la
// sesión real de Supabase Auth haya vencido. En ese caso las escrituras salían como
// anónimas y fallaban con "violates row-level security". Estas funciones detectan
// ese estado, intentan renovar la sesión y, si no se puede, avisan con claridad
// (sin cerrar la sesión local automáticamente).
var sessionLostFlag = false;

function isNetworkLikeError(err) {
    var m = String((err && (err.message || err)) || '').toLowerCase();
    return m.indexOf('failed to fetch') !== -1 || m.indexOf('networkerror') !== -1 ||
           m.indexOf('network request failed') !== -1 || m.indexOf('load failed') !== -1 ||
           m.indexOf('timeout') !== -1 || m.indexOf('timed out') !== -1 || (err && err.name === 'AuthRetryableFetchError');
}

function showSessionBanner() {
    sessionLostFlag = true;
    if (document.getElementById('session-lost-banner')) return;
    var b = document.createElement('div');
    b.id = 'session-lost-banner';
    b.style.cssText = 'position:fixed;left:8px;right:8px;bottom:70px;z-index:9999;background:#7f1d1d;color:#fff;border:1px solid #f87171;border-radius:10px;padding:10px 12px;font-size:.8rem;display:flex;gap:10px;align-items:center;justify-content:space-between;box-shadow:0 4px 16px rgba(0,0,0,.4)';
    b.innerHTML = '<span>⚠️ Tu sesión con el servidor venció. Puedes seguir viendo, pero tus cambios no se guardarán hasta que inicies sesión de nuevo.</span>' +
        '<button type="button" style="background:#fff;color:#7f1d1d;border:0;border-radius:8px;padding:6px 10px;font-weight:700;white-space:nowrap" onclick="reloginFromBanner()">Iniciar sesión</button>';
    document.body.appendChild(b);
}

function hideSessionBanner() {
    var wasLost = sessionLostFlag;
    sessionLostFlag = false;
    if (wasLost && serverState === 'expired') setServerState('checking');
    var b = document.getElementById('session-lost-banner');
    if (b) b.remove();
}

function reloginFromBanner() {
    showAuthModal('login');
    var u = document.getElementById('login-username');
    if (u && currentUser && currentUser.id) u.value = currentUser.id;
}

// Devuelve { ok:true } o { ok:false, reason:'offline'|'network'|'expired' }
async function ensureValidSession(opts) {
    opts = opts || {};
    if (!supabaseReady || !supabaseClient) return { ok: false, reason: 'offline' };
    if (!navigator.onLine) return { ok: false, reason: 'offline' };
    try {
        var res = await supabaseClient.auth.getSession();
        var sess = res && res.data && res.data.session;
        var nowSec = Math.floor(Date.now() / 1000);
        if (sess && (!sess.expires_at || sess.expires_at - nowSec > 30)) { hideSessionBanner(); return { ok: true }; }
        var r = await supabaseClient.auth.refreshSession();
        if (r && r.data && r.data.session) { hideSessionBanner(); return { ok: true }; }
        if (r && r.error && isNetworkLikeError(r.error)) { setServerState('error'); return { ok: false, reason: 'network' }; }
        if (!opts.silent) showSessionBanner();
        setServerState('expired');
        return { ok: false, reason: 'expired' };
    } catch (err) {
        if (isNetworkLikeError(err)) { setServerState('error'); return { ok: false, reason: 'network' }; }
        if (!opts.silent) showSessionBanner();
        setServerState('expired');
        return { ok: false, reason: 'expired' };
    }
}

// Mensaje claro en español para un fallo de sesión
function sessionProblemMessage(reason) {
    if (reason === 'offline') return 'No tienes conexión. Conéctate para guardar.';
    if (reason === 'network') return 'No se pudo comunicar con el servidor (señal débil). Intenta de nuevo en unos segundos.';
    return 'Tu sesión venció. Cierra sesión e inicia de nuevo para poder guardar.';
}

// Traduce errores de Supabase/PostgREST/Auth a mensajes entendibles
function friendlyError(err) {
    var raw = String((err && (err.message || err)) || '');
    var m = raw.toLowerCase();
    var code = err && (err.code || err.error_code);
    if (m.indexOf('row-level security') !== -1 || m.indexOf('permission denied') !== -1 || code === '42501')
        return 'No se pudo guardar porque tu sesión no está activa o no tienes permiso. Cierra sesión, inicia de nuevo e inténtalo otra vez.';
    if (m.indexOf('jwt') !== -1 || m.indexOf('session') !== -1 && m.indexOf('missing') !== -1 || code === 'PGRST301' || code === 'session_not_found')
        return 'Tu sesión venció. Cierra sesión e inicia de nuevo.';
    if (code === 'same_password' || m.indexOf('different from the old') !== -1)
        return 'La contraseña nueva debe ser distinta de la actual.';
    if (code === 'weak_password' || m.indexOf('weak') !== -1 || m.indexOf('at least') !== -1)
        return 'La contraseña nueva es muy débil. Usa al menos 6 caracteres, mejor con letras y números.';
    if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || (err && err.status === 429) || m.indexOf('rate limit') !== -1 || m.indexOf('too many') !== -1)
        return 'Demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo.';
    if (isNetworkLikeError(err)) return 'Problema de conexión con el servidor. Revisa tu señal e inténtalo de nuevo.';
    return 'Ocurrió un error inesperado: ' + raw;
}

function initAuth() {
    const saved = localStorage.getItem('rl_current_user');
    if (saved) {
        try {
            currentUser = JSON.parse(saved);
            userRole = currentUser.role || 'usuario';
            repAdmin = (userRole === 'admin' || userRole === 'SubAdmin');
            
            // Actualizar UI inmediatamente
            updateUserUI();
            
            if (currentUser && supabaseReady) {
                if (!navigator.onLine) {
                    // Sin conexión: la app está pensada para funcionar offline, así que
                    // NO se puede (ni se debe) verificar la sesión real contra el servidor.
                    // Se confía en la sesión local guardada, igual que se hacía antes de Auth.
                    console.log('Sin conexión: usando sesión local sin verificar contra el servidor.');
                } else {
                    // Confirmar que la sesión real de Auth siga viva, solo para decidir si se
                    // sincroniza con la nube. NUNCA se cierra la sesión local automáticamente
                    // desde aquí: cerrar sesión es una acción exclusiva del usuario (botón
                    // "Cerrar sesión"). Si no se puede confirmar la sesión (señal débil, timeout
                    // al refrescar el token, error del servidor, etc.), se sigue usando la app
                    // con los datos locales tal cual, sin pedir login de nuevo.
                    supabaseClient.auth.getSession().then(function(res) {
                        if (!res || !res.data || !res.data.session) {
                            console.warn('No se pudo confirmar la sesión con el servidor; se mantiene la sesión local, pero se avisa al usuario.');
                            // Intentar renovar; si no se puede, avisar (sin cerrar sesión local)
                            ensureValidSession();
                            return;
                        }
                        console.log('User logged in (Auth), loading songs from cloud...');
                        loadSongsFromCloud().then(function(cloudSongs) {
                            if (cloudSongs !== null) {
                                songs = cloudSongs;
                                renderLibrary();
                            }
                            updateLastAccess();
                        }).catch(function() { updateLastAccess(); });
                        verifyCurrentUserRole();
                    }).catch(function(err) {
                        // Fallo de red u otro error inesperado al verificar: NUNCA cerrar sesión
                        // por esto solo — es preferible quedarse con la sesión local (offline-first)
                        // a bloquear a alguien que sí tiene una sesión válida por un problema de red.
                        console.warn('No se pudo verificar la sesión (se mantiene la sesión local):', err.message);
                    });
                }
            }
        } catch (e) { 
            console.error('Error en initAuth:', e);
            currentUser = null; 
            updateUserUI();
        }
    } else {
        updateUserUI();
    }
}

function updateUserUI() {
    const avatar = document.getElementById('user-avatar-btn');
    const nameBtn = document.getElementById('user-name-btn');
    const dropdownContent = document.getElementById('user-dropdown-content');
    
    if (!avatar || !nameBtn || !dropdownContent) {
        console.warn('Elementos de UI no encontrados');
        return;
    }

    if (currentUser) {
        const displayName = currentUser.nombre ? currentUser.nombre + ' ' + (currentUser.apellido || '') : currentUser.id;
        const initials = currentUser.nombre ? currentUser.nombre[0] + (currentUser.apellido ? currentUser.apellido[0] : '') : currentUser.id.substring(0, 2);
        avatar.textContent = initials.toUpperCase();
        nameBtn.textContent = currentUser.id;

        dropdownContent.innerHTML = `
            <div style="padding:8px 12px;border-bottom:1px solid rgba(63,63,70,.5);margin-bottom:4px">
                <div style="font-size:.8rem;font-weight:600;color:#fff">${esc(displayName.trim())}</div>
                <div style="font-size:.7rem;color:#71717a">@${esc(currentUser.id)}</div>
            </div>
            <button class="user-dropdown-item" onclick="showChangePasswordModal()">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                Cambiar contraseña
            </button>
            <div class="user-dropdown-divider"></div>
            <button class="user-dropdown-item" onclick="handleLogout()" style="color:#f87171">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16,17 21,12 16,7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                Cerrar sesión
            </button>
        `;
    } else {
        avatar.textContent = '?';
        nameBtn.textContent = 'Invitado';

        dropdownContent.innerHTML = `
            <div style="padding:8px 12px;border-bottom:1px solid rgba(63,63,70,.5);margin-bottom:4px">
                <div style="font-size:.8rem;color:#a1a1aa">Modo local</div>
                <div style="font-size:.7rem;color:#71717a">Tus datos no se sincronizan</div>
            </div>
            <button class="user-dropdown-item" onclick="showAuthModal('login')">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10,17 15,12 10,7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
                Iniciar sesión
            </button>
            <button class="user-dropdown-item" onclick="showAuthModal('register')">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
                Crear cuenta
            </button>
        `;
    }
}

function toggleUserMenu() {
    document.getElementById('user-dropdown').classList.toggle('active');
}

document.addEventListener('click', function(e) {
    const menu = document.querySelector('.user-menu');
    const dropdown = document.getElementById('user-dropdown');
    if (menu && !menu.contains(e.target)) dropdown.classList.remove('active');
});

function showAuthModal(tab) {
    document.getElementById('auth-modal').classList.add('active');
    switchAuthTab(tab || 'login');
}

function closeAuthModal() {
    document.getElementById('auth-modal').classList.remove('active');
    document.getElementById('auth-error').classList.remove('show');
    document.getElementById('auth-success').classList.remove('show');
}

function switchAuthTab(tab) {
    const tabs = document.querySelectorAll('.auth-tab');
    tabs.forEach(t => t.classList.remove('active'));
    if (tab === 'login') {
        tabs[0].classList.add('active');
        document.getElementById('auth-login-form').style.display = 'block';
        document.getElementById('auth-register-form').style.display = 'none';
    } else {
        tabs[1].classList.add('active');
        document.getElementById('auth-login-form').style.display = 'none';
        document.getElementById('auth-register-form').style.display = 'block';
    }
    document.getElementById('auth-error').classList.remove('show');
    document.getElementById('auth-success').classList.remove('show');
}

function showAuthError(msg) {
    const el = document.getElementById('auth-error');
    el.textContent = msg;
    el.classList.add('show');
    document.getElementById('auth-success').classList.remove('show');
}

function showAuthSuccess(msg) {
    const el = document.getElementById('auth-success');
    el.textContent = msg;
    el.classList.add('show');
    document.getElementById('auth-error').classList.remove('show');
}

async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    if (!username || !password) { showAuthError('Por favor completa todos los campos'); return }
    if (!isOnline || !supabaseReady) { showAuthError('Sin conexión a internet. No se puede iniciar sesión.'); return }
    try {
        const email = usernameToAuthEmail(username);
        const { data: authData, error: authError } = await supabaseClient.auth.signInWithPassword({ email: email, password: password });
        if (authError || !authData || !authData.user) { showAuthError('Usuario o contraseña incorrectos'); return }
        const profile = await loadProfileByAuthUid(authData.user.id);
        if (!profile) { showAuthError('No se encontró tu perfil. Contacta al administrador.'); return }
        const authUid = authData.user.id;
        const data = { id: profile.username, nombre: profile.nombre, apellido: profile.apellido, role: profile.role };

        // Guardar el estado anterior solo para permitir la migración inicial de
        // una biblioteca local antigua. Si ya conocemos su propietario, nunca
        // se reutiliza al entrar con otra cuenta.
        const previousLocalSongs = Array.isArray(songs) ? songs.slice() : [];
        const previousSongsOwner = localStorage.getItem('cb_songs_owner');
        const canMigrateLegacyLocal = !previousSongsOwner && previousLocalSongs.length > 0;
        if (previousSongsOwner && previousSongsOwner !== data.id) songs = [];

        // ✅ Establecer currentUser
        currentUser = { 
            id: data.id, 
            nombre: data.nombre || '', 
            apellido: data.apellido || '', 
            role: data.role || 'usuario' 
        };
        if (authUid) currentUser._authUid = authUid;
        localStorage.setItem('rl_current_user', JSON.stringify(currentUser));
        userRole = currentUser.role;
        repAdmin = (userRole === 'admin' || userRole === 'SubAdmin');
        if (userRole === 'admin') localStorage.setItem('cb_rep_admin', 'true');
        
        // ✅ Actualizar UI ANTES de cualquier otra cosa
        updateUserUI();
        closeAuthModal();
        hideSessionBanner();
        setupRealtimeSubscriptions();
        setupPresenceChannel();

        // ✅ Actualizar last_login (sin await para no bloquear)
        try {
            await supabaseClient.from('profiles').update({ last_login: new Date().toISOString() }).eq('username', data.id);
            localStorage.setItem('cb_last_access_' + data.id, String(Date.now()));
        } catch (updateErr) {
            console.warn('⚠️ No se pudo actualizar last_login:', updateErr.message);
        }

        // ✅ Cargar canciones. [] significa "biblioteca remota vacía"; null
        // significa que no se pudo leer. Solo la migración local sin dueño
        // conocido se sube automáticamente en el primer inicio de sesión.
        const cloudSongs = await loadSongsFromCloud();
        if (cloudSongs !== null && cloudSongs.length > 0) {
            songs = cloudSongs;
            renderLibrary();
            showNotification('¡Bienvenido ' + esc(data.nombre || data.id) + '! ' + cloudSongs.length + ' canciones sincronizadas.', 'success');
        } else if (cloudSongs !== null && canMigrateLegacyLocal) {
            // La primera migración de la caché local antigua no tenía un
            // creador estable. Al vincularla explícitamente a esta cuenta,
            // queda protegida por la nueva RLS desde el primer sync.
            const migrationCreatorName = data.nombre ? data.nombre + ' ' + (data.apellido || '') : data.id;
            songs = previousLocalSongs.map(song => ({
                ...song,
                createdBy: song.createdBy || migrationCreatorName,
                createdById: song.createdById || data.id,
                needsCloudSync: true
            }));
            save('cb_songs', songs);
            await syncSongsToCloud();
            showNotification('¡Bienvenido ' + esc(data.nombre || data.id) + '! ' + songs.length + ' canciones subidas al servidor.', 'success');
            renderLibrary();
        } else if (cloudSongs !== null) {
            songs = [];
            renderLibrary();
            showNotification('¡Bienvenido ' + esc(data.nombre || data.id) + '! Tu biblioteca está vacía.', 'success');
        } else {
            // Error de lectura: conservar lo que corresponda a esta sesión,
            // pero no sincronizarlo ni borrar enlaces remotos.
            renderLibrary();
            showNotification('No se pudo cargar tu biblioteca. No se modificó la nube.', 'error');
        }
    } catch (e) {
        console.error('Error en handleLogin:', e);
        showAuthError('Error al conectar: ' + e.message);
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const nombre = document.getElementById('reg-nombre').value.trim();
    const apellido = document.getElementById('reg-apellido').value.trim();
    const usernameRaw = document.getElementById('reg-username').value.trim();
    const password = document.getElementById('reg-password').value;
    const passwordConfirm = document.getElementById('reg-password-confirm').value;
    if (!nombre || !apellido || !usernameRaw || !password) { showAuthError('Por favor completa todos los campos'); return }
    const username = usernameRaw.toLowerCase();
    const usernameSafe = username.replace(/[^a-z0-9._-]/g, '');
    if (username === 'admin') { showAuthError('Este usuario está reservado'); return }
    if (!usernameSafe || usernameSafe !== username) { showAuthError('El usuario solo puede tener letras, números, punto, guion y _'); return }
    if (password !== passwordConfirm) { showAuthError('Las contraseñas no coinciden'); return }
    const minLen = 6;
    if (password.length < minLen) { showAuthError('La contraseña debe tener al menos ' + minLen + ' caracteres'); return }
    if (!isOnline || !supabaseReady) { showAuthError('Sin conexión a internet. No se puede registrar.'); return }
    try {
        const { data: existingAdmin } = await supabaseClient.from('profiles').select('username').eq('username', username).maybeSingle();
        if (existingAdmin) { showAuthError('Este usuario ya está registrado'); return }

        const email = usernameToAuthEmail(username);
        const { data: authData, error: authError } = await supabaseClient.auth.signUp({
            email: email,
            password: password,
            options: {
                data: { username: username, nombre: nombre, apellido: apellido }
            }
        });
        if (authError) {
            const msg = (authError.message || '').toLowerCase();
            if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
                showAuthError('Este usuario ya está registrado');
                return;
            }
            throw authError;
        }
        const authUser = authData && authData.user;
        if (!authUser) { showAuthError('No se pudo crear la cuenta. Intenta de nuevo.'); return }

        // El trigger puede crear el perfil; el upsert completa sus datos usando
        // solo la tabla canónica de perfiles.
        const { error: profileError } = await supabaseClient.from('profiles').upsert({
            id: authUser.id,
            username: username,
            role: 'usuario',
            nombre: nombre,
            apellido: apellido
        }, { onConflict: 'id' });
        if (profileError) {
            console.warn('Perfil no se pudo completar en profiles:', profileError.message);
        }

        if (authData.session) {
            await supabaseClient.auth.signOut().catch(function() {});
        }

        showAuthSuccess('¡Cuenta creada! Ahora puedes iniciar sesión.');
        switchAuthTab('login');
        document.getElementById('login-username').value = username;
        document.getElementById('login-password').value = password;
    } catch (e) {
        showAuthError('Error al registrar: ' + e.message);
    }
}

function handleLogout() {
    if (supabaseClient) {
        supabaseClient.auth.signOut().catch(function(e) { console.warn('Error cerrando sesión de Auth:', e.message) });
    }
    currentUser = null;
    localStorage.removeItem('rl_current_user');
    repAdmin = false;
    userRole = 'usuario';
    localStorage.removeItem('cb_rep_admin');
    updateUserUI();
    document.getElementById('user-dropdown').classList.remove('active');
    showNotification('Sesión cerrada', 'success');
    renderLibrary();
}

function showChangePasswordModal() {
    document.getElementById('user-dropdown').classList.remove('active');
    document.getElementById('change-password-modal').classList.add('active');
    document.getElementById('cp-error').classList.remove('show');
    document.getElementById('cp-success').classList.remove('show');
    document.getElementById('cp-old-password').value = '';
    document.getElementById('cp-new-password').value = '';
    document.getElementById('cp-new-password-confirm').value = '';
}

function closeChangePasswordModal() {
    document.getElementById('change-password-modal').classList.remove('active');
}

async function handleChangePassword(e) {
    e.preventDefault();
    const oldPass = document.getElementById('cp-old-password').value;
    const newPass = document.getElementById('cp-new-password').value;
    const newPassConfirm = document.getElementById('cp-new-password-confirm').value;
    if (!oldPass || !newPass || !newPassConfirm) {
        document.getElementById('cp-error').textContent = 'Completa todos los campos';
        document.getElementById('cp-error').classList.add('show');
        return;
    }
    if (newPass !== newPassConfirm) {
        document.getElementById('cp-error').textContent = 'Las contraseñas nuevas no coinciden';
        document.getElementById('cp-error').classList.add('show');
        return;
    }
    const minLen = 6;
    if (newPass.length < minLen) {
        document.getElementById('cp-error').textContent = 'La contraseña debe tener al menos ' + minLen + ' caracteres';
        document.getElementById('cp-error').classList.add('show');
        return;
    }
    if (!isOnline || !supabaseReady || !currentUser) {
        document.getElementById('cp-error').textContent = 'No puedes cambiar la contraseña sin conexión';
        document.getElementById('cp-error').classList.add('show');
        return;
    }
    var cpErr = document.getElementById('cp-error');
    var showCpErr = function(msg) { cpErr.textContent = msg; cpErr.classList.add('show'); };
    try {
        const email = usernameToAuthEmail(currentUser.id);
        const { error: verifyError } = await supabaseClient.auth.signInWithPassword({ email: email, password: oldPass });
        if (verifyError) {
            var vcode = verifyError.code || verifyError.error_code;
            if (vcode === 'invalid_credentials' || verifyError.status === 400 || /invalid login credentials/i.test(verifyError.message || '')) {
                showCpErr('La contraseña actual es incorrecta');
            } else {
                showCpErr(friendlyError(verifyError));
            }
            return;
        }
        // signInWithPassword renueva la sesión; aun así confirmamos que exista
        const sv = await ensureValidSession();
        if (!sv.ok) { showCpErr(sessionProblemMessage(sv.reason)); return; }
        const { error: updateError } = await supabaseClient.auth.updateUser({ password: newPass });
        if (updateError) throw updateError;
        document.getElementById('cp-success').textContent = '¡Contraseña actualizada!';
        document.getElementById('cp-success').classList.add('show');
        cpErr.classList.remove('show');
        setTimeout(() => closeChangePasswordModal(), 1500);
    } catch (e) {
        console.warn('Cambio de contraseña falló:', e);
        showCpErr(friendlyError(e));
    }
}

// ============= ACTUALIZAR ÚLTIMO ACCESO =============
async function updateLastAccess() {
    // Verificar que todo esté listo
    if (!currentUser || !currentUser.id) {
        console.log('⏭️ No se puede actualizar último acceso: no hay usuario');
        return;
    }
    
    if (!supabaseReady || !supabaseClient) {
        console.log('⏭️ Supabase no está listo, reintentando en 2s...');
        setTimeout(updateLastAccess, 2000);
        return;
    }
    
    try {
        // Solo actualiza si pasaron más de 5 minutos desde la última actualización
        const lastUpdate = localStorage.getItem('cb_last_access_' + currentUser.id);
        const now = Date.now();
        if (lastUpdate && (now - parseInt(lastUpdate, 10)) < 300000) {
            console.log('⏭️ Último acceso actualizado recientemente, omitiendo');
            return;
        }

        console.log('📝 Actualizando último acceso para:', currentUser.id);
        
        const { error } = await supabaseClient
            .from('profiles')
            .update({ last_login: new Date().toISOString() })
            .eq('username', currentUser.id);
        
        if (error) {
            console.warn('⚠️ Error al actualizar last_login:', error.message);
            return;
        }
        
        localStorage.setItem('cb_last_access_' + currentUser.id, String(now));
        console.log('✅ Último acceso actualizado');
    } catch (e) {
        console.warn('⚠️ No se pudo actualizar last_access:', e.message);
    }
}

// Cuando la PWA vuelve a primer plano después de estar en segundo plano (muy
// común en celular: la app casi nunca se "cierra" de verdad, solo se minimiza),
// no pasa de nuevo por initAuth() porque no hay recarga real de la página — así
// que "última conexión" se quedaba congelada aunque la persona siguiera usando
// la app con su sesión ya viva. Esto lo corrige: cada vez que la pestaña/app
// vuelve a estar visible, se intenta actualizar (el throttle de 5 min de
// updateLastAccess() evita que esto genere escrituras de más).
document.addEventListener('visibilitychange', function() {
    if (document.visibilityState === 'visible' && currentUser && supabaseReady) {
        updateLastAccess();
    }
});
// Re-verificar la sesión real al volver a la app o al recuperar conexión (máx. 1 vez/min)
var _lastSessionCheck = 0;
function recheckSessionSoon() {
    if (!currentUser || !supabaseReady || !navigator.onLine) return;
    if (Date.now() - _lastSessionCheck < 60000) return;
    _lastSessionCheck = Date.now();
    ensureValidSession();
}
document.addEventListener('visibilitychange', function() { if (document.visibilityState === 'visible') recheckSessionSoon(); });
window.addEventListener('online', recheckSessionSoon);
// ============= REPERTORIOS FUNCTIONS =============
// Construye el modelo que usa la interfaz para una canción dentro de un
// repertorio. Los nombres antiguos (titulo, artista, etc.) se mantienen solo
// como alias en memoria para no reescribir toda la UI; nunca se leen de
// canciones_repertorio. El contenido siempre viene de songs.
function canonicalSongToRepertorioLocal(link, canonical) {
    const hasCanonical = !!canonical;
    const title = hasCanonical ? (canonical.title || 'Sin título') : 'Canción no disponible';
    const artist = hasCanonical ? (canonical.artist || 'Desconocido') : '—';
    const lyrics = hasCanonical ? (canonical.lyrics || '') : '';
    const originalKey = hasCanonical ? (canonical.original_key || 'C') : 'C';
    const tempo = hasCanonical ? (canonical.tempo || 0) : 0;
    const compas = hasCanonical ? (canonical.compas || '') : '';
    const audioUrl = hasCanonical && canonical.audio_url ? normalizeVocalAudioUrl(canonical.audio_url) : null;
    const audioOriginalUrl = hasCanonical && canonical.audio_original_url ? normalizeVocalAudioUrl(canonical.audio_original_url) : null;
    const createdAt = hasCanonical ? (canonical.created_at || null) : null;
    const updatedAt = hasCanonical ? (canonical.updated_at || null) : null;
    const createdBy = hasCanonical ? (canonical.created_by || '') : '';
    const createdById = hasCanonical ? (canonical.created_by_id || '') : '';
    const modifiedBy = hasCanonical ? (canonical.modified_by || '') : '';

    return {
        ...link,
        // Campos canónicos para código nuevo.
        title,
        artist,
        lyrics,
        original_key: originalKey,
        tempo,
        compas,
        audio_url: audioUrl,
        audio_original_url: audioOriginalUrl,
        created_at: createdAt,
        updated_at: updatedAt,
        created_by: createdBy,
        created_by_id: createdById,
        modified_by: modifiedBy,
        // Alias de presentación heredados; también vienen exclusivamente de songs.
        titulo: title,
        artista: artist,
        letra_acordes: lyrics,
        tono_original: originalKey,
        createdAt,
        updatedAt,
        createdBy,
        createdById,
        modifiedBy
    };
}

async function loadRepertorios() {
    // En offline se conserva la copia local y no se intenta ni siquiera la
    // limpieza automática de duplicados, que sería una escritura remota.
    if (!supabaseReady || !isOnline) return;
    try {
        const { data: reps, error: e1 } = await supabaseClient.from('repertorios').select('*').order('fecha_domingo', { ascending: false });
        if (e1) throw e1;
        const REP_SONG_LINK_COLUMNS = 'id,repertorio_id,source_song_id,dia,orden,vocalista_domingo,vocalista_lunes,coros_domingo,coros_lunes,coros_domingo_b,coros_lunes_b,created_at';
        const { data: songLinks, error: e2 } = await supabaseClient.from('canciones_repertorio').select(REP_SONG_LINK_COLUMNS);
        if (e2) throw e2;

        // songs es la única fuente de contenido de la canción. canciones_repertorio
        // solo aporta la relación con el repertorio, el día/orden y las vocales.
        const sourceSongIds = Array.from(new Set((songLinks || []).map(s => s.source_song_id).filter(Boolean)));
        let canonicalSongById = new Map();
        if (sourceSongIds.length > 0) {
            const { data: canonicalRows, error: canonicalErr } = await supabaseClient
                .from('songs')
                .select('*')
                .in('id', sourceSongIds);
            if (canonicalErr) throw canonicalErr;
            canonicalSongById = new Map((canonicalRows || []).map(row => [row.id, row]));
        }

        const songsData = (songLinks || []).map(link => {
            const canonical = canonicalSongById.get(link.source_song_id);
            if (!canonical) {
                console.warn('[Songs master] No existe songs.id para canciones_repertorio.source_song_id:', link.source_song_id);
            }
            return canonicalSongToRepertorioLocal(link, canonical);
        });

        let vocalAudios = [];
        try {
            const VOCAL_AUDIO_COLUMNS = 'id,cancion_repertorio_id,repertorio_id,source_song_id,coro_number,dia,part,audio_url,audio_path,updated_at';
            const { data: vaData, error: vaErr } = await supabaseClient.from('vocal_audios').select(VOCAL_AUDIO_COLUMNS);
            if (!vaErr && vaData) vocalAudios = vaData.map(va => ({ ...va, audio_url: va.audio_url ? normalizeVocalAudioUrl(va.audio_url) : va.audio_url }));
        } catch (e) { console.log('vocal_audios table may not exist yet') }

        // ✅ Deduplicar registros: agrupar por source_song_id + coro_number + dia y eliminar extras
        try {
            const seen = {};
            const duplicateIds = [];
            for (const va of vocalAudios) {
                const key = (va.source_song_id || '') + '|' + (va.coro_number || '') + '|' + (va.dia || '') + '|' + (va.part || 'a');
                if (seen[key]) {
                    duplicateIds.push(va.id);
                } else {
                    seen[key] = true;
                }
            }
            if (duplicateIds.length > 0) {
                console.log('🧹 Eliminando', duplicateIds.length, 'registros duplicados de vocal_audios');
                await supabaseClient.from('vocal_audios').delete().in('id', duplicateIds);
                vocalAudios = vocalAudios.filter(va => !duplicateIds.includes(va.id));
            }
        } catch (dedupErr) {
            console.warn('⚠️ Error deduplicando vocal_audios:', dedupErr.message);
        }

        const vocalAudiosBySong = {};
        vocalAudios.forEach(va => {
            const key = va.source_song_id || va.cancion_repertorio_id;
            if (!vocalAudiosBySong[key]) vocalAudiosBySong[key] = [];
            vocalAudiosBySong[key].push(va);
        });

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        for (const r of reps) {
            if (r.estado === 'activo' && r.fecha_lunes) {
                const lunesDate = new Date(r.fecha_lunes + 'T12:00:00');
                lunesDate.setHours(0, 0, 0, 0);
                if (lunesDate < today) {
                    r.estado = 'archivado';
                    try { await supabaseClient.from('repertorios').update({ estado: 'archivado' }).eq('id', r.id) } catch (e) { console.log('Auto-archive error:', e.message) }
                }
            }
        }

        repertorios = reps.sort((a, b) => b.fecha_domingo > a.fecha_domingo ? 1 : -1).map(r => {
            const canciones = songsData.filter(s => s.repertorio_id === r.id).sort((a, b) => a.orden - b.orden);
            const repVocalAudios = [];
            canciones.forEach(s => {
                const key = s.source_song_id || s.id;
                if (vocalAudiosBySong[key]) {
                    vocalAudiosBySong[key].forEach(va => {
                        if (!repVocalAudios.find(x => x.source_song_id === va.source_song_id && x.coro_number === va.coro_number && x.dia === va.dia && (x.part || 'a') === (va.part || 'a'))) {
                            repVocalAudios.push(va);
                        }
                    });
                }
            });
            return { ...r, canciones, vocalAudios: repVocalAudios };
        });
        save('cb_repertorios', repertorios);
        console.log('Loaded', repertorios.length, 'repertorios');
        setServerState('ok');
    } catch (err) {
        console.error('Error loading repertorios:', err);
        setServerState('error');
        // Si ya hay una copia guardada (de una carga anterior), la dejamos tal cual en
        // pantalla en vez de taparla con un mensaje de error — el indicador de arriba
        // ("Sin conexión") ya avisa que no es lo más reciente.
        if (repertorios.length === 0) {
            const c = document.getElementById('rep-list');
            if (c) c.innerHTML = '<div class="empty"><h2 style="color:#f87171">Error de conexión</h2><p>' + err.message + '</p></div>';
        }
    }
}

// ============= ESTADO REAL DE CONEXIÓN CON EL SERVIDOR =============
// "ok" solo si una lectura real a Supabase salió bien (o el canal en vivo quedó
// suscrito). No hace consultas propias: reutiliza las que la app ya hace.
var serverState = 'checking';   // checking | ok | error | expired
var serverOkAt = 0;

function setServerState(state) {
    // Con la sesión vencida, una lectura pública exitosa NO cuenta como conectado
    if (state === 'ok' && sessionLostFlag) return;
    if (state === 'ok') serverOkAt = Date.now();
    if (serverState === state) { if (state !== 'ok') return; }
    serverState = state;
    showConnectionStatus();
}

function getServerStatusInfo() {
    if (!isOnline) return { key: 'offline', color: '#f87171', text: 'Sin conexión: viendo la última copia guardada, puede no ser lo más reciente. No podrás guardar cambios hasta reconectar.', short: 'Sin conexión: viendo la última copia guardada' };
    if (serverState === 'expired') return { key: 'expired', color: '#f87171', text: 'Sesión vencida: inicia sesión de nuevo para guardar cambios.', short: 'Sesión vencida: inicia sesión de nuevo' };
    if (serverState === 'error') return { key: 'error', color: '#f87171', text: 'Sin respuesta del servidor: viendo la última copia guardada.', short: 'Sin respuesta del servidor: viendo la última copia guardada' };
    if (serverState === 'ok') return { key: 'ok', color: '#4ade80', text: 'Conectado', short: 'Conectado: datos leídos del servidor' };
    return { key: 'checking', color: '#a1a1aa', text: 'Conectando…', short: 'Conectando con el servidor…' };
}

function showServerDotInfo() {
    var info = getServerStatusInfo();
    if (typeof showNotification === 'function') showNotification(info.short, info.key === 'ok' ? 'success' : (info.key === 'checking' ? 'info' : 'error'));
}

function showConnectionStatus() {
    var info = getServerStatusInfo();
    // Puntito junto al subtítulo de la Biblioteca
    var dot = document.getElementById('conn-dot');
    if (dot) {
        dot.innerHTML = ' · <span style="color:' + info.color + '">●</span>';
        dot.title = info.short;
        dot.setAttribute('aria-label', info.short);
    }
    const status = document.getElementById('rep-connection-status');
    if (!status) return;
    const onlineBadge = '<span style="color:#a1a1aa;font-size:.65rem">🟢 ' + onlineRegisteredCount + ' en línea</span>';
    if (info.key === 'ok' || info.key === 'checking') {
        status.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center"><span style="color:' + info.color + ';font-size:.65rem">● ' + info.text + '</span>' + (info.key === 'ok' ? onlineBadge : '') + '</div>';
    } else {
        status.innerHTML = '<span style="color:' + info.color + ';font-size:.65rem">● ' + info.text + '</span>';
    }
}

function getSongNoteHtml(s) {
    if (!s) return '';
    var html = '<div style="margin-top:10px;padding:8px 10px;background:rgba(39,39,42,.3);border:1px solid rgba(63,63,70,.3);border-radius:8px;font-size:.7rem;color:#71717a;line-height:1.6">';
    var createdDate = (s.createdAt || s.created_at) ? new Date(s.createdAt || s.created_at).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' }) : '';
    var createdBy = s.createdBy || s.created_by || '';
    var modifiedDate = (s.updatedAt && s.updatedAt !== s.createdAt) ? new Date(s.updatedAt).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' }) : '';
    var modifiedBy = s.modifiedBy || s.modified_by || s.modificado_por || '';
    if (!modifiedDate && s.fecha_modificacion) { modifiedDate = new Date(s.fecha_modificacion).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' }) }
    if (createdDate && createdBy) { html += '<div>📅 Fecha de creación: ' + createdDate + ' — Creado por: <span style="color:#a1a1aa">' + esc(createdBy) + '</span></div>' } else if (createdDate) { html += '<div>📅 Fecha de creación: ' + createdDate + '</div>' }
    if (modifiedDate && modifiedBy) { html += '<div>✏️ Última modificación: ' + modifiedDate + ' — Modificado por: <span style="color:#a1a1aa">' + esc(modifiedBy) + '</span></div>' }
    html += '</div>';
    return html;
}

// ============= VOCAL NOTES FUNCTIONS =============
async function loadSectionNotes(sourceSongId, dia) {
    var cacheKey = sourceSongId + '_' + dia;
    if (vocalNotesCache[cacheKey] !== undefined) return vocalNotesCache[cacheKey];
    if (!supabaseReady || !sourceSongId) { vocalNotesCache[cacheKey] = {}; return {} }
    try {
        var result = await supabaseClient.from('vocal_notes').select('notas').eq('source_song_id', sourceSongId).eq('dia', dia).maybeSingle();
        var raw = (result.data && result.data.notas) ? result.data.notas : '';
        var parsed = {};
        if (raw) { try { parsed = JSON.parse(raw) } catch (e) { parsed = { '_raw': raw } } }
        vocalNotesCache[cacheKey] = parsed;
        return parsed;
    } catch (e) { console.log('loadSectionNotes error:', e.message);
        vocalNotesCache[cacheKey] = {}; return {} }
}

async function saveSectionNote(sourceSongId, dia, sectionName, noteText) {
    if (!canEditVocals() || !sourceSongId) {
        if (!isOnline) blockIfOffline();
        return;
    }
    var cacheKey = sourceSongId + '_' + dia;
    var notes = await loadSectionNotes(sourceSongId, dia);
    if (noteText) { notes[sectionName] = noteText } else { delete notes[sectionName] }
    vocalNotesCache[cacheKey] = notes;
    if (!supabaseReady || !sourceSongId) return;
    var userName = currentUser ? (currentUser.nombre ? currentUser.nombre + ' ' + (currentUser.apellido || '') : currentUser.id) : '';
    var notasStr = JSON.stringify(notes);
    try {
        var existing = await supabaseClient.from('vocal_notes').select('id').eq('source_song_id', sourceSongId).eq('dia', dia).maybeSingle();
        if (existing.data && existing.data.id) {
            await supabaseClient.from('vocal_notes').update({ notas: notasStr, updated_at: Date.now() }).eq('id', existing.data.id);
        } else {
            await supabaseClient.from('vocal_notes').insert({ source_song_id: sourceSongId, dia: dia, notas: notasStr, created_by: userName, created_at: Date.now(), updated_at: Date.now() });
        }
    } catch (e) { console.error('saveSectionNote error:', e.message) }
}

function onSectionNoteInput(sourceSongId, dia, sectionName, input) {
    if (!canEditVocals()) {
        if (!isOnline) blockIfOffline();
        return;
    }
    var cacheKey = sourceSongId + '_' + dia + '_' + sectionName;
    var notes = vocalNotesCache[sourceSongId + '_' + dia] || {};
    if (input.value) { notes[sectionName] = input.value } else { delete notes[sectionName] }
    vocalNotesCache[sourceSongId + '_' + dia] = notes;
    var statusEl = input.parentNode.querySelector('.section-note-status');
    if (statusEl) { statusEl.textContent = 'Guardando...';
        statusEl.style.color = '#fbbf24' }
    if (vocalNotesTimers[cacheKey]) clearTimeout(vocalNotesTimers[cacheKey]);
    vocalNotesTimers[cacheKey] = setTimeout(async function() {
        await saveSectionNote(sourceSongId, dia, sectionName, input.value);
        if (statusEl) { statusEl.textContent = '\u2713';
            statusEl.style.color = '#4ade80';
            setTimeout(function() { statusEl.textContent = '' }, 1500) }
    }, 800);
}

function toggleVocalNotesLib(sourceSongId, dia, btnEl) {
    if (markModeSurface === 'library') closeMarkMode();
    if (libVocalMode === dia) { libVocalMode = null } else { libVocalMode = dia }
    vocalNotesCache = {};
    renderView();
}

// ============= AUDIO FUNCTIONS =============
function stopAllAudio() {
    if (viewAudioEl) { viewAudioEl.pause();
        viewAudioEl.currentTime = 0;
        viewAudioEl = null;
        viewAudioPlaying = false }
    if (viewAudioOrigEl) { viewAudioOrigEl.pause();
        viewAudioOrigEl.currentTime = 0;
        viewAudioOrigEl = null;
        viewAudioOrigPlaying = false }
    if (repAudioEl) { repAudioEl.pause();
        repAudioEl.currentTime = 0;
        repAudioEl = null;
        repAudioPlaying = false }
    if (repAudioOrigEl) { repAudioOrigEl.pause();
        repAudioOrigEl.currentTime = 0;
        repAudioOrigEl = null;
        repAudioOrigPlaying = false }
    Object.keys(vocalAudioPlayers).forEach(function(k) { try { vocalAudioPlayers[k].pause();
            vocalAudioPlayers[k].currentTime = 0 } catch (e) {} });
    vocalAudioPlayers = {};
    vocalAudioCurrentKey = null;
    stopVocalAudioProgress();
    updateViewAudioBtn();
    updateViewAudioOrigBtn();
    updateAudioBtn();
    updateRepAudioOrigBtn();
    updateVocalAudioButtons();
}

// ============= VIEW AUDIO FUNCTIONS =============
let audioOfflineHintShown = false;
function notifyAudioOfflinePreparation() {
    if (!isOnline || audioOfflineHintShown) return;
    audioOfflineHintShown = true;
    showNotification('Si aún no está guardado, el audio completo se descargará antes de empezar para poder usarlo sin conexión.', 'info');
}

function toggleViewAudio() {
    const s = songs.find(x => x.id === viewingSongId);
    if (!s || !s.audio_url) return;
    const audioUrl = normalizeVocalAudioUrl(s.audio_url);
    
    if (!viewAudioEl) {
        viewAudioEl = new Audio();
        viewAudioEl.crossOrigin = 'anonymous';
        viewAudioEl.preload = 'auto';
        
        viewAudioEl.addEventListener('loadedmetadata', function() {
            const dur = document.getElementById('view-audio-duration');
            if (dur) dur.textContent = formatTime(this.duration);
            // Actualizar barra después de cargar
            updateViewAudioProgress();
        });
        
        viewAudioEl.addEventListener('timeupdate', function() {
            updateViewAudioProgress();
        });
        
        viewAudioEl.addEventListener('ended', function() {
            viewAudioPlaying = false;
            updateViewAudioBtn();
        });
        
        viewAudioEl.addEventListener('error', function() {
            console.error('Audio error:', this.error);
            viewAudioPlaying = false;
            updateViewAudioBtn();
            showNotification('Error al cargar el audio', 'error');
        });
        
        viewAudioEl.src = audioUrl;
    }
    
    if (viewAudioPlaying) {
        viewAudioEl.pause();
        viewAudioPlaying = false;
    } else {
        notifyAudioOfflinePreparation();
        viewAudioEl.play().catch(function(e) {
            console.error('Play error:', e);
            showNotification('Error al reproducir', 'error');
        });
        viewAudioPlaying = true;
    }
    updateViewAudioBtn();
}

function updateViewAudioProgress() {
    if (!viewAudioEl || !viewAudioEl.duration) return;
    const pct = (viewAudioEl.currentTime / viewAudioEl.duration) * 100;
    const fill = document.getElementById('view-audio-fill');
    if (fill) fill.style.width = Math.min(pct, 100) + '%';
    const cur = document.getElementById('view-audio-current');
    if (cur) cur.textContent = formatTime(viewAudioEl.currentTime);
}

function updateViewAudioBtn() {
    const icon = document.getElementById('view-audio-icon');
    if (!icon) return;
    if (viewAudioPlaying) {
        icon.outerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="#000" stroke="#000" stroke-width="2.5" id="view-audio-icon"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
    } else {
        icon.outerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5" id="view-audio-icon"><polygon points="5,3 19,12 5,21"/></svg>';
    }
}

function seekViewAudio(e) {
    if (!viewAudioEl || !viewAudioEl.duration) {
        // Si el audio no está listo, esperar a que se cargue
        if (viewAudioEl) {
            viewAudioEl.addEventListener('loadedmetadata', function() {
                seekViewAudio(e);
            }, { once: true });
        }
        return;
    }
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const pct = Math.max(0, Math.min(1, x));
    const newTime = pct * viewAudioEl.duration;
    if (isFinite(newTime) && newTime >= 0) {
        viewAudioEl.currentTime = newTime;
        const fill = document.getElementById('view-audio-fill');
        if (fill) fill.style.width = (pct * 100) + '%';
        const cur = document.getElementById('view-audio-current');
        if (cur) cur.textContent = formatTime(newTime);
    }
}

function seekViewAudioTouch(e) {
    e.preventDefault();
    if (!viewAudioEl || !viewAudioEl.duration) {
        if (viewAudioEl) {
            viewAudioEl.addEventListener('loadedmetadata', function() {
                seekViewAudioTouch(e);
            }, { once: true });
        }
        return;
    }
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const touch = e.touches[0];
    if (!touch) return;
    const x = (touch.clientX - rect.left) / rect.width;
    const pct = Math.max(0, Math.min(1, x));
    const newTime = pct * viewAudioEl.duration;
    if (isFinite(newTime) && newTime >= 0) {
        viewAudioEl.currentTime = newTime;
        const fill = document.getElementById('view-audio-fill');
        if (fill) fill.style.width = (pct * 100) + '%';
        const cur = document.getElementById('view-audio-current');
        if (cur) cur.textContent = formatTime(newTime);
    }
}

// ============= VIEW AUDIO FUNCTIONS (Canción original) =============
// Reproductor propio, separado del de Secuencia arriba, para no arriesgar el
// que ya está en uso — mismo comportamiento, apuntando a audio_original_url.
function toggleViewAudioOriginal() {
    const s = songs.find(x => x.id === viewingSongId);
    if (!s || !s.audio_original_url) return;
    const audioUrl = normalizeVocalAudioUrl(s.audio_original_url);

    if (!viewAudioOrigEl) {
        viewAudioOrigEl = new Audio();
        viewAudioOrigEl.crossOrigin = 'anonymous';
        viewAudioOrigEl.preload = 'auto';

        viewAudioOrigEl.addEventListener('loadedmetadata', function() {
            const dur = document.getElementById('view-audio-original-duration');
            if (dur) dur.textContent = formatTime(this.duration);
            updateViewAudioOrigProgress();
        });

        viewAudioOrigEl.addEventListener('timeupdate', function() {
            updateViewAudioOrigProgress();
        });

        viewAudioOrigEl.addEventListener('ended', function() {
            viewAudioOrigPlaying = false;
            updateViewAudioOrigBtn();
        });

        viewAudioOrigEl.addEventListener('error', function() {
            console.error('Audio error:', this.error);
            viewAudioOrigPlaying = false;
            updateViewAudioOrigBtn();
            showNotification('Error al cargar el audio', 'error');
        });

        viewAudioOrigEl.src = audioUrl;
    }

    if (viewAudioOrigPlaying) {
        viewAudioOrigEl.pause();
        viewAudioOrigPlaying = false;
    } else {
        notifyAudioOfflinePreparation();
        viewAudioOrigEl.play().catch(function(e) {
            console.error('Play error:', e);
            showNotification('Error al reproducir', 'error');
        });
        viewAudioOrigPlaying = true;
    }
    updateViewAudioOrigBtn();
}

function updateViewAudioOrigProgress() {
    if (!viewAudioOrigEl || !viewAudioOrigEl.duration) return;
    const pct = (viewAudioOrigEl.currentTime / viewAudioOrigEl.duration) * 100;
    const fill = document.getElementById('view-audio-original-fill');
    if (fill) fill.style.width = Math.min(pct, 100) + '%';
    const cur = document.getElementById('view-audio-original-current');
    if (cur) cur.textContent = formatTime(viewAudioOrigEl.currentTime);
}

function updateViewAudioOrigBtn() {
    const icon = document.getElementById('view-audio-original-icon');
    if (!icon) return;
    if (viewAudioOrigPlaying) {
        icon.outerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="#000" stroke="#000" stroke-width="2.5" id="view-audio-original-icon"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
    } else {
        icon.outerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5" id="view-audio-original-icon"><polygon points="5,3 19,12 5,21"/></svg>';
    }
}

function seekViewAudioOriginal(e) {
    if (!viewAudioOrigEl || !viewAudioOrigEl.duration) {
        if (viewAudioOrigEl) {
            viewAudioOrigEl.addEventListener('loadedmetadata', function() { seekViewAudioOriginal(e) }, { once: true });
        }
        return;
    }
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const pct = Math.max(0, Math.min(1, x));
    const newTime = pct * viewAudioOrigEl.duration;
    if (isFinite(newTime) && newTime >= 0) {
        viewAudioOrigEl.currentTime = newTime;
        const fill = document.getElementById('view-audio-original-fill');
        if (fill) fill.style.width = (pct * 100) + '%';
        const cur = document.getElementById('view-audio-original-current');
        if (cur) cur.textContent = formatTime(newTime);
    }
}

function seekViewAudioOriginalTouch(e) {
    e.preventDefault();
    if (!viewAudioOrigEl || !viewAudioOrigEl.duration) {
        if (viewAudioOrigEl) {
            viewAudioOrigEl.addEventListener('loadedmetadata', function() { seekViewAudioOriginalTouch(e) }, { once: true });
        }
        return;
    }
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const touch = e.touches[0];
    if (!touch) return;
    const x = (touch.clientX - rect.left) / rect.width;
    const pct = Math.max(0, Math.min(1, x));
    const newTime = pct * viewAudioOrigEl.duration;
    if (isFinite(newTime) && newTime >= 0) {
        viewAudioOrigEl.currentTime = newTime;
        const fill = document.getElementById('view-audio-original-fill');
        if (fill) fill.style.width = (pct * 100) + '%';
        const cur = document.getElementById('view-audio-original-current');
        if (cur) cur.textContent = formatTime(newTime);
    }
}

// ============= REP AUDIO FUNCTIONS =============
function toggleRepAudio() {
    const r = repertorios.find(x => x.id === viewingRepId);
    if (!r) return;
    const s = r.canciones.find(x => x.id === viewingRepSongId);
    if (!s || !s.audio_url) return;
    const audioUrl = normalizeVocalAudioUrl(s.audio_url);
    
    if (!repAudioEl) {
        repAudioEl = new Audio();
        repAudioEl.crossOrigin = 'anonymous';
        repAudioEl.preload = 'auto';
        
        repAudioEl.addEventListener('loadedmetadata', function() {
            const dur = document.getElementById('rep-audio-duration');
            if (dur) dur.textContent = formatTime(this.duration);
            updateRepAudioProgress();
        });
        
        repAudioEl.addEventListener('timeupdate', function() {
            updateRepAudioProgress();
        });
        
        repAudioEl.addEventListener('ended', function() {
            repAudioPlaying = false;
            updateAudioBtn();
        });
        
        repAudioEl.addEventListener('error', function() {
            console.error('Rep audio error:', this.error);
            repAudioPlaying = false;
            updateAudioBtn();
            showNotification('Error al cargar el audio', 'error');
        });
        
        repAudioEl.src = audioUrl;
    }
    
    if (repAudioPlaying) {
        repAudioEl.pause();
        repAudioPlaying = false;
    } else {
        notifyAudioOfflinePreparation();
        repAudioEl.play().catch(function(e) {
            console.error('Play error:', e);
            showNotification('Error al reproducir', 'error');
        });
        repAudioPlaying = true;
    }
    updateAudioBtn();
}

function updateRepAudioProgress() {
    if (!repAudioEl || !repAudioEl.duration) return;
    const pct = (repAudioEl.currentTime / repAudioEl.duration) * 100;
    const fill = document.getElementById('rep-audio-fill');
    if (fill) fill.style.width = Math.min(pct, 100) + '%';
    const cur = document.getElementById('rep-audio-current');
    if (cur) cur.textContent = formatTime(repAudioEl.currentTime);
}

function updateAudioBtn() {
    const btn = document.querySelector('.audio-play-btn');
    if (!btn) return;
    if (repAudioPlaying) {
        btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="#000" stroke="#000" stroke-width="2.5"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
    } else {
        btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5"><polygon points="5,3 19,12 5,21"/></svg>';
    }
}

function seekRepAudio(e) {
    if (!repAudioEl || !repAudioEl.duration) {
        if (repAudioEl) {
            repAudioEl.addEventListener('loadedmetadata', function() {
                seekRepAudio(e);
            }, { once: true });
        }
        return;
    }
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const pct = Math.max(0, Math.min(1, x));
    const newTime = pct * repAudioEl.duration;
    if (isFinite(newTime) && newTime >= 0) {
        repAudioEl.currentTime = newTime;
        const fill = document.getElementById('rep-audio-fill');
        if (fill) fill.style.width = (pct * 100) + '%';
        const cur = document.getElementById('rep-audio-current');
        if (cur) cur.textContent = formatTime(newTime);
    }
}

function seekRepAudioTouch(e) {
    e.preventDefault();
    if (!repAudioEl || !repAudioEl.duration) {
        if (repAudioEl) {
            repAudioEl.addEventListener('loadedmetadata', function() {
                seekRepAudioTouch(e);
            }, { once: true });
        }
        return;
    }
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const touch = e.touches[0];
    if (!touch) return;
    const x = (touch.clientX - rect.left) / rect.width;
    const pct = Math.max(0, Math.min(1, x));
    const newTime = pct * repAudioEl.duration;
    if (isFinite(newTime) && newTime >= 0) {
        repAudioEl.currentTime = newTime;
        const fill = document.getElementById('rep-audio-fill');
        if (fill) fill.style.width = (pct * 100) + '%';
        const cur = document.getElementById('rep-audio-current');
        if (cur) cur.textContent = formatTime(newTime);
    }
}

// ---- Canción original dentro de Repertorio: solo reproducción (subir/borrar
// siempre se hace desde Biblioteca), reproductor propio y separado del de arriba.
function toggleRepAudioOriginal() {
    const r = repertorios.find(x => x.id === viewingRepId);
    if (!r) return;
    const s = r.canciones.find(x => x.id === viewingRepSongId);
    if (!s || !s.audio_original_url) return;
    const audioUrl = normalizeVocalAudioUrl(s.audio_original_url);

    if (!repAudioOrigEl) {
        repAudioOrigEl = new Audio();
        repAudioOrigEl.crossOrigin = 'anonymous';
        repAudioOrigEl.preload = 'auto';

        repAudioOrigEl.addEventListener('loadedmetadata', function() {
            const dur = document.getElementById('rep-audio-original-duration');
            if (dur) dur.textContent = formatTime(this.duration);
            updateRepAudioOrigProgress();
        });

        repAudioOrigEl.addEventListener('timeupdate', function() {
            updateRepAudioOrigProgress();
        });

        repAudioOrigEl.addEventListener('ended', function() {
            repAudioOrigPlaying = false;
            updateRepAudioOrigBtn();
        });

        repAudioOrigEl.addEventListener('error', function() {
            console.error('Rep audio (original) error:', this.error);
            repAudioOrigPlaying = false;
            updateRepAudioOrigBtn();
            showNotification('Error al cargar el audio', 'error');
        });

        repAudioOrigEl.src = audioUrl;
    }

    if (repAudioOrigPlaying) {
        repAudioOrigEl.pause();
        repAudioOrigPlaying = false;
    } else {
        notifyAudioOfflinePreparation();
        repAudioOrigEl.play().catch(function(e) {
            console.error('Play error:', e);
            showNotification('Error al reproducir', 'error');
        });
        repAudioOrigPlaying = true;
    }
    updateRepAudioOrigBtn();
}

function updateRepAudioOrigProgress() {
    if (!repAudioOrigEl || !repAudioOrigEl.duration) return;
    const pct = (repAudioOrigEl.currentTime / repAudioOrigEl.duration) * 100;
    const fill = document.getElementById('rep-audio-original-fill');
    if (fill) fill.style.width = Math.min(pct, 100) + '%';
    const cur = document.getElementById('rep-audio-original-current');
    if (cur) cur.textContent = formatTime(repAudioOrigEl.currentTime);
}

function updateRepAudioOrigBtn() {
    const btn = document.getElementById('rep-audio-original-play-btn');
    if (!btn) return;
    if (repAudioOrigPlaying) {
        btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="#000" stroke="#000" stroke-width="2.5"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
    } else {
        btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5"><polygon points="5,3 19,12 5,21"/></svg>';
    }
}

function seekRepAudioOriginal(e) {
    if (!repAudioOrigEl || !repAudioOrigEl.duration) {
        if (repAudioOrigEl) repAudioOrigEl.addEventListener('loadedmetadata', function() { seekRepAudioOriginal(e) }, { once: true });
        return;
    }
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const pct = Math.max(0, Math.min(1, x));
    const newTime = pct * repAudioOrigEl.duration;
    if (isFinite(newTime) && newTime >= 0) {
        repAudioOrigEl.currentTime = newTime;
        const fill = document.getElementById('rep-audio-original-fill');
        if (fill) fill.style.width = (pct * 100) + '%';
        const cur = document.getElementById('rep-audio-original-current');
        if (cur) cur.textContent = formatTime(newTime);
    }
}

function seekRepAudioOriginalTouch(e) {
    e.preventDefault();
    if (!repAudioOrigEl || !repAudioOrigEl.duration) {
        if (repAudioOrigEl) repAudioOrigEl.addEventListener('loadedmetadata', function() { seekRepAudioOriginalTouch(e) }, { once: true });
        return;
    }
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const touch = e.touches[0];
    if (!touch) return;
    const x = (touch.clientX - rect.left) / rect.width;
    const pct = Math.max(0, Math.min(1, x));
    const newTime = pct * repAudioOrigEl.duration;
    if (isFinite(newTime) && newTime >= 0) {
        repAudioOrigEl.currentTime = newTime;
        const fill = document.getElementById('rep-audio-original-fill');
        if (fill) fill.style.width = (pct * 100) + '%';
        const cur = document.getElementById('rep-audio-original-current');
        if (cur) cur.textContent = formatTime(newTime);
    }
}

// ============= VOCAL AUDIO FUNCTIONS =============
function stopVocalAudioProgress() {
    if (vocalAudioInterval) { clearInterval(vocalAudioInterval);
        vocalAudioInterval = null }
}

function setupVocalAudioProgress(audio, key) {
    audio.addEventListener('loadedmetadata', function() {
        updateVocalAudioProgress(key);
    });
    audio.addEventListener('timeupdate', function() {
        updateVocalAudioProgress(key);
    });
}

function updateVocalAudioProgress(key) {
    const audio = vocalAudioPlayers[key];
    if (!audio || !audio.duration) return;
    if (vocalAudioCurrentKey !== key) return;
    const pct = (audio.currentTime / audio.duration) * 100;
    const fill = document.getElementById('vocal-audio-fill');
    if (fill) fill.style.width = Math.min(pct, 100) + '%';
    const cur = document.getElementById('vocal-audio-current');
    if (cur) cur.textContent = formatTime(audio.currentTime);
    const dur = document.getElementById('vocal-audio-duration');
    if (dur) dur.textContent = formatTime(audio.duration);
}

function seekVocalAudio(e) {
    const audio = vocalAudioPlayers[vocalAudioCurrentKey];
    if (!audio || !audio.duration) {
        if (audio) {
            audio.addEventListener('loadedmetadata', function() {
                seekVocalAudio(e);
            }, { once: true });
        }
        return;
    }
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const pct = Math.max(0, Math.min(1, x));
    const newTime = pct * audio.duration;
    if (isFinite(newTime) && newTime >= 0) {
        audio.currentTime = newTime;
        const fill = document.getElementById('vocal-audio-fill');
        if (fill) fill.style.width = (pct * 100) + '%';
        const cur = document.getElementById('vocal-audio-current');
        if (cur) cur.textContent = formatTime(newTime);
    }
}

function seekVocalAudioTouch(e) {
    e.preventDefault();
    const audio = vocalAudioPlayers[vocalAudioCurrentKey];
    if (!audio || !audio.duration) {
        if (audio) {
            audio.addEventListener('loadedmetadata', function() {
                seekVocalAudioTouch(e);
            }, { once: true });
        }
        return;
    }
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const touch = e.touches[0];
    if (!touch) return;
    const x = (touch.clientX - rect.left) / rect.width;
    const pct = Math.max(0, Math.min(1, x));
    const newTime = pct * audio.duration;
    if (isFinite(newTime) && newTime >= 0) {
        audio.currentTime = newTime;
        const fill = document.getElementById('vocal-audio-fill');
        if (fill) fill.style.width = (pct * 100) + '%';
        const cur = document.getElementById('vocal-audio-current');
        if (cur) cur.textContent = formatTime(newTime);
    }
}

function updateVocalAudioButtons() {
    document.querySelectorAll('[data-vocal-key]').forEach(function(btn) {
        var key = btn.getAttribute('data-vocal-key');
        if (vocalAudioCurrentKey === key && vocalAudioPlayers[key] && !vocalAudioPlayers[key].paused) {
            btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
            btn.style.color = '#f59e0b';
        } else if (vocalAudioCurrentKey === key && vocalAudioPlayers[key]) {
            btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>';
            btn.style.color = '#f59e0b';
        } else {
            btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>';
            btn.style.color = '#4ade80';
        }
    });
    updateVocalAudioPlayerBar();
}

function updateVocalAudioPlayerBar() {
    var bar = document.getElementById('vocal-audio-player-bar');
    if (!bar) return;
    if (vocalAudioCurrentKey && vocalAudioPlayers[vocalAudioCurrentKey]) {
        bar.style.display = 'flex';
    } else {
        bar.style.display = 'none';
    }
}

function toggleVocalAudioFromBar() {
    var audio = vocalAudioPlayers[vocalAudioCurrentKey];
    if (!audio) return;
    if (!audio.paused) {
        audio.pause();
        updateVocalAudioButtons();
    } else {
        audio.play().catch(function(e) { console.error(e) });
        updateVocalAudioButtons();
    }
}

function playVocalAudio(key, url) {
    url = normalizeVocalAudioUrl(url);
    
    if (vocalAudioCurrentKey === key && vocalAudioPlayers[key]) {
        if (!vocalAudioPlayers[key].paused) {
            vocalAudioPlayers[key].pause();
            updateVocalAudioButtons();
            return true;
        } else {
            notifyAudioOfflinePreparation();
            vocalAudioPlayers[key].play().catch(function(e) { console.error('Resume error:', e) });
            updateVocalAudioButtons();
            return true;
        }
    }
    
    if (vocalAudioCurrentKey && vocalAudioPlayers[vocalAudioCurrentKey]) {
        vocalAudioPlayers[vocalAudioCurrentKey].pause();
        vocalAudioPlayers[vocalAudioCurrentKey].currentTime = 0;
        delete vocalAudioPlayers[vocalAudioCurrentKey];
        vocalAudioCurrentKey = null;
    }
    
    if (repAudioEl) {
        repAudioEl.pause();
        repAudioPlaying = false;
        updateAudioBtn();
    }
    if (viewAudioEl) {
        viewAudioEl.pause();
        viewAudioPlaying = false;
        updateViewAudioBtn();
    }
    
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    
    audio.addEventListener('error', function() {
        console.error('Vocal audio error:', this.error);
        showNotification('Error al cargar audio vocal', 'error');
    });
    
    audio.addEventListener('ended', function() {
        delete vocalAudioPlayers[key];
        if (vocalAudioCurrentKey === key) {
            vocalAudioCurrentKey = null;
        }
        updateVocalAudioButtons();
    });
    
    setupVocalAudioProgress(audio, key);
    audio.src = url;
    vocalAudioPlayers[key] = audio;
    vocalAudioCurrentKey = key;
    
    notifyAudioOfflinePreparation();
    audio.play().then(function() {
        console.log('Playing vocal audio');
        updateVocalAudioButtons();
    }).catch(function(e) {
        console.error('Play error:', e);
        delete vocalAudioPlayers[key];
        vocalAudioCurrentKey = null;
        showNotification('No se pudo reproducir el audio vocal', 'error');
    });
    return true;
}

// Elimina estas funciones si existen:

// ============= AUDIO UPLOAD FUNCTIONS =============
// Generalizado por tipo: 'secuencia' (audio_url, obligatorio/siempre visible)
// o 'cancion' (audio_original_url, opcional, se oculta si está vacío).
function audioTipoCol(tipo) { return tipo === 'cancion' ? 'audio_original_url' : 'audio_url' }
function audioTipoLabel(tipo) { return tipo === 'cancion' ? 'Canción' : 'Secuencia' }
function audioTipoSuffix(tipo) { return tipo === 'cancion' ? '_cancion' : '' }

async function handleAudioUpload(e) {
    const file = e.target.files[0];
    const tipo = audioUploadTipo || 'secuencia';
    const col = audioTipoCol(tipo);
    if (!file || !audioUploadSongId) return;
    if (blockIfOffline() || !canUploadAudio()) { e.target.value = ''; audioUploadSongId = null; return }
    if (!supabaseReady) { alert('Sin conexión a Supabase'); return }

    const si = songs.findIndex(s => s.id === audioUploadSongId);
    if (si === -1) { alert('Canción no encontrada');
        e.target.value = '';
        audioUploadSongId = null; return }
    const songTitle = songs[si].title;
    const songId = songs[si].id;

    const sendFilename = songId + audioTipoSuffix(tipo) + '.' + getAudioExtension(file);

    const zoneId = tipo === 'cancion' ? 'view-upload-zone-original' : 'view-upload-zone';
    const zone = document.getElementById(zoneId);
    if (zone) { zone.innerHTML = '<div class="upload-progress"><div class="upload-progress-bar"><div class="upload-progress-fill" id="upload-fill" style="width:10%"></div></div><p style="font-size:.75rem;color:#a1a1aa;margin-top:8px">Subiendo ' + esc(songTitle) + '...</p></div>' }

    const btnAttr = tipo === 'cancion' ? 'data-audio-upload-original' : 'data-audio-upload';
    const btn = document.querySelector('[' + btnAttr + '="' + audioUploadSongId + '"]');
    if (btn) btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="spin"><circle cx="12" cy="12" r="10"/></svg>';

    try {
        const fill = document.getElementById('upload-fill');
        if (fill) fill.style.width = '15%';

        // El audio ya solo vive en songs (no hay copias en canciones_repertorio
        // que limpiar): si había un archivo anterior de este mismo tipo, se borra.
        if (songs[si][col]) {
            try {
                const storedKey = extractR2Key(songs[si][col]);
                const deleteUrl = getR2DeleteUrl(storedKey);
                await r2Fetch(deleteUrl, { method: 'DELETE' });
                console.log('✅ Audio anterior (' + tipo + ') eliminado:', storedKey);
            } catch (e) { console.warn('⚠️ No se pudo eliminar archivo anterior:', e.message) }
        }

        if (fill) fill.style.width = '35%';

        const formData = new FormData();
        formData.append('file', file, sendFilename);
        formData.append('folder', 'songs');
        const uploadRes = await r2Fetch(R2_WORKER_URL + '/upload', { method: 'POST', body: formData });
        const uploadData = await uploadRes.json();

        if (uploadData.error) {
            alert('Error al subir audio: ' + uploadData.error);
            if (viewingSongId === audioUploadSongId) { renderView() } else { renderLibrary() }
            e.target.value = '';
            audioUploadSongId = null;
            return;
        }

        if (fill) fill.style.width = '65%';

        const audioUrl = normalizeVocalAudioUrl(uploadData.url);
        if (!audioUrl) {
            alert('Error: Worker no devolvió URL');
            if (viewingSongId === audioUploadSongId) { renderView() } else { renderLibrary() }
            e.target.value = '';
            audioUploadSongId = null;
            return;
        }

        songs[si][col] = audioUrl;
        songs[si].needsCloudSync = true;
        save('cb_songs', songs);

        if (currentUser && supabaseReady) {
            try { await syncSongsToCloud() } catch (e) { console.log('syncSongsToCloud after upload failed:', e.message) }
        }

        if (fill) fill.style.width = '85%';

        try { await loadRepertorios() } catch (e) { console.log('Reload repertorios error:', e.message) }

        if (fill) fill.style.width = '100%';
        await new Promise(r => setTimeout(r, 500));

        if (viewingSongId === audioUploadSongId) { renderView() } else { renderLibrary() }
        if (viewingRepId) { renderRepertorioView() }

        showNotif('import-notification', audioTipoLabel(tipo) + ' vinculada a "' + songTitle + '"', 'success');

    } catch (err) {
        alert('Error al subir audio: ' + err.message);
        if (viewingSongId === audioUploadSongId) { renderView() } else { renderLibrary() }
    }
    e.target.value = '';
    audioUploadSongId = null;
logActivity('audio_uploaded', {
    type: 'song',
    audioType: tipo,
    fileSize: file.size,
    songTitle: songTitle
}, 'song', songId);
}

function triggerAudioUpload(songId, tipo) {
    if (!canUploadAudio()) { if (!isOnline) blockIfOffline(); return }
    audioUploadTipo = tipo || 'secuencia';
    // Si es iOS, mostrar menú con opción de grabar (solo para Secuencia, que es
    // la que se suele grabar en vivo; Canción normalmente es un archivo ya hecho)
    if (isIOS() && audioUploadTipo === 'secuencia') {
        triggerAudioUploadWithRecording(songId);
    } else {
        audioUploadSongId = songId;
        document.getElementById('audio-upload-input').click();
    }
}

async function removeSongAudio(songId, tipo) {
    tipo = tipo || 'secuencia';
    const col = audioTipoCol(tipo);
    if (!canUploadAudio()) { if (!isOnline) blockIfOffline(); return }
    if (!confirm('¿Eliminar el audio (' + audioTipoLabel(tipo) + ') vinculado a esta canción?')) return;
    const si = songs.findIndex(s => s.id === songId);
    if (si === -1) return;
    const s = songs[si];

    // --- Eliminar de R2 correctamente ---
    if (s[col]) {
        try {
            let path = s[col];
            // Si es URL de Supabase, extrae la ruta
            if (path.includes('supabase.co')) {
                const match = path.match(/\/storage\/v1\/object\/public\/([^?]+)/);
                if (match) path = match[1];
            } else {
                path = extractR2Key(path);
            }
            
            // Usar la función helper para construir la URL correcta
            const deleteUrl = getR2DeleteUrl(path);
            console.log('📤 Eliminando audio (' + tipo + ') de canción:', deleteUrl);
            
            const response = await r2Fetch(deleteUrl, { method: 'DELETE' });
            
            if (!response.ok) {
                const errorText = await response.text();
                console.warn('⚠️ No se pudo eliminar de R2:', response.status, errorText);
            } else {
                console.log('✅ Audio de canción eliminado de R2:', path);
            }
        } catch (e) {
            console.warn('⚠️ Error eliminando audio de canción:', e.message);
        }
    }

    // Limpiar en la base de datos local
    songs[si][col] = null;
    songs[si].needsCloudSync = true;
    save('cb_songs', songs);

    // Limpiar en Supabase: songs es la única fuente compartida ahora, así que
    // un solo upsert basta para que todos dejen de verlo.
    if (currentUser && supabaseReady) {
        try { await syncSongsToCloud() } catch (e) { console.log('syncSongsToCloud tras borrar audio falló:', e.message) }
    }

    try { await loadRepertorios() } catch (e) { console.log("Reload repertorios error:", e.message) }
    
    if (viewingSongId === songId) { renderView() } else { renderLibrary() }
    if (viewingRepId) { renderRepertorioView() }
    
    showNotif('import-notification', audioTipoLabel(tipo) + ' desvinculada de "' + s.title + '"', 'success');
    logActivity('audio_deleted', {
        type: 'song',
        audioType: tipo,
        songTitle: s.title
    }, 'song', songId);
}

// ============= SYNC REPERTORIO FUNCTIONS =============
// No existe sincronización de copias: songs es el único origen del contenido.
// canciones_repertorio solo conserva datos propios del vínculo y del repertorio.
async function renumberRepSongs(repId) {
    const r = repertorios.find(x => x.id === repId);
    if (!r || !r.canciones.length) return;
    const sorted = [...r.canciones].sort((a, b) => (a.orden || 0) - (b.orden || 0));
    for (let i = 0; i < sorted.length; i++) {
        const newOrder = i + 1;
        if (sorted[i].orden !== newOrder) {
            sorted[i].orden = newOrder;
            await supabaseClient.from('canciones_repertorio').update({ orden: newOrder }).eq('id', sorted[i].id);
        }
    }
}

// ============= LIBRARY FUNCTIONS =============
function renderGuestLibraryBanner() {
    const listEl = document.getElementById('song-list');
    if (!listEl) return;
    let banner = document.getElementById('guest-library-banner');
    if (currentUser) {
        if (banner) banner.remove();
        return;
    }
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'guest-library-banner';
        banner.style.cssText = 'margin-bottom:10px;padding:8px 10px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.3);border-radius:8px;font-size:.72rem;color:#fbbf24;line-height:1.5';
        banner.innerHTML = '🔓 Estás sin cuenta: tu biblioteca solo se guarda en este dispositivo. Mira <a href="#" onclick="event.preventDefault();showPage(\'repertorios\')" style="color:#fbbf24;text-decoration:underline">Repertorios</a> para lo último, o <a href="#" onclick="event.preventDefault();showAuthModal(\'register\')" style="color:#fbbf24;text-decoration:underline">regístrate</a> para guardarla automáticamente.';
        listEl.parentNode.insertBefore(banner, listEl);
    }
}

function renderLibrary() {
    renderGuestLibraryBanner();
    const q = (document.getElementById('search-input').value || '').toLowerCase();
    let filtered = q ? songs.filter(s => s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)) : [...songs];
    filtered.sort((a, b) => a.title.localeCompare(b.title, 'es', { sensitivity: 'base' }));
    document.getElementById('song-count').textContent = songs.length + ' canciones';
    const c = document.getElementById('song-list');
    if (filtered.length === 0) {
        c.innerHTML = '<div class="empty"><div class="empty-icon"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#52525b" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></div><h2>' + (songs.length === 0 ? 'Sin canciones aún' : 'Sin resultados') + '</h2><p>' + (songs.length === 0 ? 'Agrega tu primera canción o importa archivos' : 'Intenta con otra búsqueda') + '</p>' + (songs.length === 0 ? '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button class="btn btn-amber" onclick="showPage(\'add\')">Agregar canción</button><button class="btn btn-zinc" onclick="document.getElementById(\'import-input\').click()">Importar archivo</button></div>' : '') + '</div>';
        return;
    }
    c.innerHTML = filtered.map(s => {
        const il = lists.filter(l => l.songIds.includes(s.id)).length;
        return '<div class="card" onclick="viewSong(\'' + s.id + '\')" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:8px"><div style="flex:1;min-width:0"><div class="card-title"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> ' + esc(s.title) + (!canEditRepSongs() && isSongInAnyRepertorio(s.sourceId || s.id) ? ' 🔒' : '') + '</div><div class="card-artist">' + esc(s.artist) + '</div><div class="card-meta"><span class="tag tag-key">' + dn(s.originalKey) + '</span>' + (s.tempo ? '<span class="tag tag-zinc">' + s.tempo + ' BPM</span>' : '') + (s.compas ? '<span class="tag tag-zinc">' + s.compas + '</span>' : '') + s.tags.slice(0, 2).map(t => '<span class="tag tag-zinc">' + esc(t) + '</span>').join('') + (il > 0 ? '<span class="tag-list"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/></svg> ' + il + '</span>' : '') + (s.audio_url ? '<span class="tag" style="background:rgba(34,197,94,.2);color:#4ade80">🎵 Secuencia</span>' : '') + (s.audio_original_url ? '<span class="tag" style="background:rgba(96,165,250,.2);color:#60a5fa">🎤 Canción</span>' : '') + '</div></div><div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0">' + (canUploadAudio() ? '<button class="btn-icon" onclick="event.stopPropagation();triggerAudioUpload(\'' + s.id + '\',\'secuencia\')" data-audio-upload="' + s.id + '" title="' + (s.audio_url ? 'Cambiar Secuencia' : 'Subir Secuencia') + '" style="color:' + (s.audio_url ? '#4ade80' : '#71717a') + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17,8 12,3 7,8"/><line x1="12" y1="3" x2="12" y2="15"/></svg></button>' : '') + '<button class="btn-icon btn-icon-red" onclick="event.stopPropagation();confirmDeleteSong(\'' + s.id + '\')" title="Eliminar de biblioteca" style="flex-shrink:0;align-self:flex-start"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' + '</div></div></div>';
    }).join('');
}

function renderKeyGrid() {
    document.getElementById('key-grid-form').innerHTML = KEY_VALUES.map((k, i) =>
        '<button class="key-option ' + (formKey === k ? 'current' : 'other') + '" onclick="formKey=\'' + k + '\';renderKeyGrid()">' + KEY_NAMES[i] + '</button>'
    ).join('')
}

function resetForm() {
    editingSongId = null;
    document.getElementById('form-title').textContent = 'Nueva canción';
    document.getElementById('input-title').value = '';
    document.getElementById('input-artist').value = '';
    document.getElementById('input-lyrics').value = '';
    document.getElementById('input-tempo').value = '';
    document.getElementById('input-compas').value = '';
    formKey = 'C';
    formTags = [];
    renderFormTags();
    renderKeyGrid();
}

function renderFormTags() {
    document.getElementById('tag-list').innerHTML = formTags.map(t => '<span class="tag-item">' + esc(t) + ' <button class="tag-remove" onclick="removeFormTag(\'' + esc(t) + '\')">×</button></span>').join('')
}

function addTag() {
    const i = document.getElementById('input-tag'),
        t = i.value.trim();
    if (t && !formTags.includes(t)) { formTags.push(t);
        renderFormTags() }
    i.value = ''
}

function removeFormTag(t) { formTags = formTags.filter(x => x !== t);
    renderFormTags() }

function toggleHelp() { document.getElementById('help-box').classList.toggle('hidden') }

function saveSong() {
    if (blockIfOffline()) return;
    const t = document.getElementById('input-title').value.trim(),
        a = document.getElementById('input-artist').value.trim() || 'Desconocido',
        l = document.getElementById('input-lyrics').value.trim();
    const bpm = parseInt(document.getElementById('input-tempo').value) || 0;
    const cmp = document.getElementById('input-compas').value.trim() || '';
    if (!t || !l) { alert('Título y letra son obligatorios'); return }
    if (editingSongId) {
        const i = songs.findIndex(s => s.id === editingSongId);
        if (i !== -1) {
            if (!canEditSong(songs[i])) { alert('Solo el creador de la canción o Admin, SubAdmin y D. Músicos pueden editarla.'); return }
            var userName = currentUser ? (currentUser.nombre ? currentUser.nombre + ' ' + (currentUser.apellido || '') : currentUser.id) : '';
            songs[i] = { ...songs[i], title: t, artist: a, lyrics: l, originalKey: formKey, tags: [...formTags], tempo: bpm || songs[i].tempo || 0, compas: cmp || songs[i].compas || '', audio_url: songs[i].audio_url || null, updatedAt: Date.now(), modifiedBy: userName || songs[i].modifiedBy || '', createdById: songs[i].createdById || (currentUser ? currentUser.id : ''), needsCloudSync: true };
    logActivity('song_updated', { 
        title: t, 
        artist: a, 
        originalKey: formKey,
        tempo: bpm,
        compas: cmp
    }, 'song', editingSongId);
        }
    } else {
        var dk = detectKey(l);
        var creatorName = currentUser ? (currentUser.nombre ? currentUser.nombre + ' ' + (currentUser.apellido || '') : currentUser.id) : '';
        songs.unshift({ id: genId(), title: t, artist: a, lyrics: l, originalKey: formKey || dk, currentKey: formKey || dk, tags: [...formTags], tempo: bpm, compas: cmp, audio_url: null, audio_original_url: null, createdAt: Date.now(), updatedAt: Date.now(), createdBy: creatorName || '', createdById: currentUser ? currentUser.id : '', needsCloudSync: true })

logActivity('song_created', { 
    title: t, 
    artist: a, 
    originalKey: formKey || dk,
    tempo: bpm,
    compas: cmp
}, 'song', songs[0].id);
    }
    save('cb_songs', songs);
    editingSongId = null;
    showPage('library');
    if (currentUser && supabaseReady) { syncSongsToCloud() }
}

function viewSong(id) {
    closeMarkMode();
    libVocalMode = null;
    viewingSongId = id;
    viewReturnTo = null;
    showPage('view')
}

function editSong() {
    if (blockIfOffline()) return;
    const s = songs.find(x => x.id === viewingSongId);
    if (!s) return;
    if (!canEditSong(s)) { alert('Solo el creador de la canción o Admin, SubAdmin y D. Músicos pueden editarla.'); return }
    editingSongId = s.id;
    document.getElementById('form-title').textContent = 'Editar canción';
    document.getElementById('input-title').value = s.title;
    document.getElementById('input-artist').value = s.artist;
    document.getElementById('input-lyrics').value = s.lyrics;
    document.getElementById('input-tempo').value = s.tempo || '';
    document.getElementById('input-compas').value = s.compas || '';
    formKey = s.originalKey;
    formTags = [...s.tags];
    renderFormTags();
    renderKeyGrid();
    showPage('add')
}

async function confirmDeleteSong(id) {
    if (blockIfOffline()) return;
    const s = songs.find(x => x.id === id);
    if (!confirm('¿Eliminar esta canción de tu biblioteca?')) { return }
    const songId = s ? s.id : id;
    const uid = s ? (s.sourceId || s.id) : id;

    if (!s || !(await isSongAudioNeededElsewhere(uid))) {
        const extensions = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'webm'];
        for (const ext of extensions) {
            try { await r2Fetch(R2_WORKER_URL + '/file/songs/' + songId + '.' + ext, { method: 'DELETE' }) } catch (e) {}
        }
        if (s && s.audio_url) {
            try { await r2Fetch(R2_WORKER_URL + '/file/' + extractR2Key(s.audio_url), { method: 'DELETE' }) } catch (e) {}
        }
    }

    songs = songs.filter(s => s.id !== id);
    lists.forEach(l => l.songIds = l.songIds.filter(sid => sid !== id));
    save('cb_songs', songs);
    save('cb_lists', lists);
    renderLibrary();
    if (currentUser && supabaseReady) { syncSongsToCloud({ allowLinkDeletes: true, deleteSongIds: [uid] }) }
    logActivity('song_deleted', {
        title: s ? s.title : '',
        artist: s ? s.artist : ''
    }, 'song', songId);
}

async function deleteCurrentSong() {
    if (blockIfOffline()) return;
    const s = songs.find(x => x.id === viewingSongId);
    if (!confirm('¿Eliminar esta canción de tu biblioteca?')) { return }
    const songId = s ? s.id : viewingSongId;
    const uid = s ? (s.sourceId || s.id) : viewingSongId;

    if (!s || !(await isSongAudioNeededElsewhere(uid))) {
        const extensions = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'webm'];
        for (const ext of extensions) {
            try { await r2Fetch(R2_WORKER_URL + '/file/songs/' + songId + '.' + ext, { method: 'DELETE' }) } catch (e) {}
        }
        if (s && s.audio_url) {
            try { await r2Fetch(R2_WORKER_URL + '/file/' + extractR2Key(s.audio_url), { method: 'DELETE' }) } catch (e) {}
        }
    }

    songs = songs.filter(s => s.id !== viewingSongId);
    lists.forEach(l => l.songIds = l.songIds.filter(sid => sid !== viewingSongId));
    save('cb_songs', songs);
    save('cb_lists', lists);
    showPage('library');
    if (currentUser && supabaseReady) { syncSongsToCloud({ allowLinkDeletes: true, deleteSongIds: [uid] }) }
    logActivity('song_deleted', {
        title: s ? s.title : '',
        artist: s ? s.artist : ''
    }, 'song', songId);
}

async function saveRepSongToLibrary() {
    if (blockIfOffline()) return;
    const r = repertorios.find(x => x.id === viewingRepId);
    if (!r) return;
    const repSong = r.canciones.find(x => x.id === viewingRepSongId);
    if (!repSong || !repSong.source_song_id) return;

    const sourceSongId = repSong.source_song_id;
    if (songs.some(x => (x.sourceId || x.id) === sourceSongId)) {
        alert('Esta canción ya está en tu biblioteca');
        return;
    }

    // Aunque el repertorio ya tenga un modelo de presentación, al guardar la
    // canción en la biblioteca se vuelve a leer el registro maestro de songs.
    if (!supabaseReady || !supabaseClient) {
        alert('No se pudo consultar songs. Intenta de nuevo con conexión.');
        return;
    }
    const { data: canonicalRow, error } = await supabaseClient
        .from('songs')
        .select('*')
        .eq('id', sourceSongId)
        .maybeSingle();
    if (error || !canonicalRow) {
        alert('No se encontró la canción maestra en songs.');
        return;
    }

    const localSong = canonicalSongToLocal(canonicalRow, 'repertorio');
    localSong.repSongId = repSong.id;
    localSong.repId = r.id;
    songs.unshift(localSong);
    save('cb_songs', songs);
    const btn = document.getElementById('save-rep-btn');
    if (btn) { btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20,6 9,17 4,12"/></svg> Guardada';
        btn.style.background = 'rgba(34,197,94,.2)';
        btn.style.color = '#4ade80';
        btn.style.borderColor = 'rgba(34,197,94,.3)';
        btn.disabled = true }
    if (currentUser && supabaseReady) { syncSongsToCloud() }
}

// ============= VIEW FUNCTIONS =============
async function renderView() {
    const s = songs.find(x => x.id === viewingSongId);
    if (!s) return;
    const nav = document.getElementById('view-nav');
    if (viewReturnTo === 'listview' && viewingListId) {
        const l = lists.find(x => x.id === viewingListId);
        if (l) {
            const listSongs = l.songIds.map(sid => songs.find(x => x.id === sid)).filter(Boolean);
            if (listSongs.length > 1) {
                nav.classList.remove('hidden');
                document.getElementById('view-nav-info').textContent = (listNavIndex + 1) + ' / ' + listSongs.length;
                document.getElementById('view-prev-btn').disabled = listNavIndex <= 0;
                document.getElementById('view-next-btn').disabled = listNavIndex >= listSongs.length - 1;
            } else { nav.classList.add('hidden') }
        } else { nav.classList.add('hidden') }
    } else { nav.classList.add('hidden') }

    const ntBtn = document.getElementById('lib-notation-toggle');
    if (ntBtn) ntBtn.innerHTML = useFlats ? '♭' : '#';
    const metaParts = [];
    if (s.tempo) metaParts.push(s.tempo + ' BPM');
    if (s.compas) metaParts.push(s.compas);
    document.getElementById('view-song-info').innerHTML = '<h1 style="font-size:1.1rem;font-weight:700;color:#fff">' + esc(s.title) + '</h1><p style="font-size:.8rem;color:#a1a1aa">' + esc(s.artist) + '</p>' + (metaParts.length > 0 ? '<div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap">' + metaParts.map(m => '<span class="tag tag-zinc">' + m + '</span>').join('') + '</div>' : '');

    var _vnSrc = s.sourceId || s.id;
    document.getElementById('view-key-selector').innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;width:100%">' +
        '<button class="key-btn" onclick="changeKey(-1)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15,18 9,12 15,6"/></svg></button>' +
        '<button id="lib-notation-toggle" onclick="toggleNotation()" class="key-btn" style="font-size:.85rem;font-family:monospace;color:#fbbf24" title="Alternar entre \u266D y #">' + (useFlats ? '\u266D' : '#') + '</button>' +
        '<div class="key-display"><div class="key-note">' + dn(s.currentKey) + '</div>' + (s.currentKey !== s.originalKey ? '<button class="key-original" onclick="resetKey()"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1,4 1,10 7,10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg> Original: ' + dn(s.originalKey) + '</button>' : '') + '</div>' +
        '<button class="key-btn" onclick="changeKey(1)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9,18 15,12 9,6"/></svg></button>' +
        '<div class="lib-notes-row">' + (_vnSrc ? '<button class="lib-notes-btn" onclick="toggleVocalNotesLib(\'' + _vnSrc + '\',\'domingo\',this)">\u{1f4dd} Domingo</button><button class="lib-notes-btn" onclick="toggleVocalNotesLib(\'' + _vnSrc + '\',\'lunes\',this)">\u{1f4dd} Lunes</button>' : '') + '</div></div>';

    if (libVocalMode) {
        document.querySelectorAll('.lib-notes-btn').forEach(function(b) {
            b.classList.remove('active');
            if (b.getAttribute('onclick') && b.getAttribute('onclick').indexOf(libVocalMode) !== -1) b.classList.add('active')
        })
    }

    const il = lists.filter(l => l.songIds.includes(s.id));
    document.getElementById('view-song-location').innerHTML = il.length > 0 ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15,3 21,3 21,9"/><line x1="10" y1="14" x2="21" y2="3"/></svg> En listas: ' + il.map(l => l.name).join(', ') : '';

    // En app.js, en la función renderView(), reemplaza la sección del audio:
const audioSection = document.getElementById('view-audio-section');
const secuenciaHtml = s.audio_url
    ? ('<div class="audio-player" id="view-audio-player"><button class="audio-play-btn" onclick="toggleViewAudio()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5" id="view-audio-icon"><polygon points="5,3 19,12 5,21"/></svg></button><div class="audio-progress"><div class="audio-bar" onclick="seekViewAudio(event)" ontouchstart="seekViewAudioTouch(event)" ontouchmove="seekViewAudioTouch(event)" style="touch-action:none"><div class="audio-bar-fill" id="view-audio-fill" style="width:0%"></div></div><div class="audio-time"><span id="view-audio-current">0:00</span><span id="view-audio-duration">--:--</span></div></div>' + (canUploadAudio() ? '<button class="btn-icon" onclick="triggerAudioUpload(\'' + s.id + '\',\'secuencia\')" title="Cambiar audio" style="color:#71717a"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17,8 12,3 7,8"/><line x1="12" y1="3" x2="12" y2="15"/></svg></button><button class="btn-icon btn-icon-red" onclick="removeSongAudio(\'' + s.id + '\',\'secuencia\')" title="Eliminar audio" style="color:#f87171"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' : '') + '</div>')
    : (canUploadAudio() ? ('<div class="upload-zone" onclick="triggerAudioUpload(\'' + s.id + '\',\'secuencia\')" id="view-upload-zone"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#71717a" stroke-width="2" style="margin:0 auto 8px;display:block"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17,8 12,3 7,8"/><line x1="12" y1="3" x2="12" y2="15"/></svg><p style="font-size:.8rem;color:#a1a1aa;margin-bottom:4px">Subir audio de esta canción</p><p style="font-size:.65rem;color:#71717a">MP3, WAV, OGG — el audio quedará vinculado a la canción</p></div>') : '');

// "Canción" (audio_original_url) es opcional: si un usuario normal no la tiene
// cargada, el bloque entero no aparece (ni la etiqueta).
let cancionHtml = '';
if (s.audio_original_url) {
    cancionHtml = '<div class="audio-player" id="view-audio-original-player"><button class="audio-play-btn" onclick="toggleViewAudioOriginal()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5" id="view-audio-original-icon"><polygon points="5,3 19,12 5,21"/></svg></button><div class="audio-progress"><div class="audio-bar" onclick="seekViewAudioOriginal(event)" ontouchstart="seekViewAudioOriginalTouch(event)" ontouchmove="seekViewAudioOriginalTouch(event)" style="touch-action:none"><div class="audio-bar-fill" id="view-audio-original-fill" style="width:0%"></div></div><div class="audio-time"><span id="view-audio-original-current">0:00</span><span id="view-audio-original-duration">--:--</span></div></div>' + (canUploadAudio() ? '<button class="btn-icon" onclick="triggerAudioUpload(\'' + s.id + '\',\'cancion\')" title="Cambiar audio" style="color:#71717a"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17,8 12,3 7,8"/><line x1="12" y1="3" x2="12" y2="15"/></svg></button><button class="btn-icon btn-icon-red" onclick="removeSongAudio(\'' + s.id + '\',\'cancion\')" title="Eliminar audio" style="color:#f87171"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' : '') + '</div>';
} else if (canUploadAudio()) {
    cancionHtml = '<div class="upload-zone" onclick="triggerAudioUpload(\'' + s.id + '\',\'cancion\')" id="view-upload-zone-original"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#71717a" stroke-width="2" style="margin:0 auto 8px;display:block"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17,8 12,3 7,8"/><line x1="12" y1="3" x2="12" y2="15"/></svg><p style="font-size:.8rem;color:#a1a1aa;margin-bottom:4px">Subir la canción original (opcional)</p><p style="font-size:.65rem;color:#71717a">MP3, WAV, OGG — para escuchar de referencia</p></div>';
}

const libraryAudioCollapsed = loadCollapsePref('cb_lib_audio_collapsed', true);
const libraryAudioCount = (s.audio_url ? 1 : 0) + (s.audio_original_url ? 1 : 0);
const libraryAudioContent = '<div style="font-size:.7rem;color:#71717a;font-weight:600;margin-bottom:4px">🎵 Secuencia</div>' + secuenciaHtml
    + (cancionHtml ? '<div style="font-size:.7rem;color:#71717a;font-weight:600;margin:14px 0 4px">🎤 Canción</div>' + cancionHtml : '');
audioSection.innerHTML = '<div style="background:rgba(27,27,30,.4);border:1px solid rgba(245,158,11,.2);border-radius:10px;padding:10px;margin-bottom:6px"><button onclick="toggleLibraryAudioCollapse()" style="width:100%;display:flex;align-items:center;justify-content:space-between;background:none;border:none;padding:2px 0;cursor:pointer"><span style="font-size:.8rem;font-weight:600;color:#d4d4d8;display:flex;align-items:center;gap:6px"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> Audio (' + libraryAudioCount + ')</span>' + collapseChevronSvg(!libraryAudioCollapsed) + '</button><div style="display:' + (libraryAudioCollapsed ? 'none' : '') + ';margin-top:8px">' + libraryAudioContent + '</div></div>';


    const semi = getS(s.originalKey, s.currentKey);
    var _vnSrc2 = s.sourceId || s.id;
    var _vocalNotes = {};
    if (libVocalMode && _vnSrc2) { _vocalNotes = await loadSectionNotes(_vnSrc2, libVocalMode) }

    if (libVocalMode) {
        var _libLines = [];
        s.lyrics.split('\n').forEach(function(line) {
            var t = semi !== 0 ? transposeLine(line, semi) : line;
            if (/\[[^\]]+\]/.test(t)) {
                var stripped = t.replace(/\s*\[[^\]]+\]\s*/g, ' ').trim();
                if (!stripped) { return }
                var h2 = '<div class="lyrics-line">';
                if (/\(([^)]+)\)/.test(t)) {
                    var secMatch = t.match(/\(([^)]+)\)/);
                    var secName = secMatch ? secMatch[1] : '';
                    var idMatch = t.match(/\)\s*\{(\d+)\}/);
                    var secId = idMatch ? idMatch[1] : '';
                    var noteKey = secId ? secName + '_' + secId : secName;
                    var displayLine = stripped.replace(/\s*\{\d+\}/g, '');
                    h2 += displayLine.replace(/\(([^)]+)\)/g, '<span class="lyrics-section">$1</span>');
                    if (_vocalNotes[noteKey]) { h2 += '<span class="section-note-display">' + esc(_vocalNotes[noteKey]) + '</span>' }
                } else { h2 += stripped }
                _libLines.push(h2 + '</div>')
            } else if (/\(([^)]+)\)/.test(t)) {
                var secMatch2 = t.match(/\(([^)]+)\)/);
                var secName2 = secMatch2 ? secMatch2[1] : '';
                var idMatch2 = t.match(/\)\s*\{(\d+)\}/);
                var secId2 = idMatch2 ? idMatch2[1] : '';
                var noteKey2 = secId2 ? secName2 + '_' + secId2 : secName2;
                var displayLine2 = t.replace(/\s*\{\d+\}/g, '');
                var h3 = '<div class="lyrics-line">' + displayLine2.replace(/\(([^)]+)\)/g, '<span class="lyrics-section">$1</span>');
                if (_vocalNotes[noteKey2]) { h3 += '<span class="section-note-display">' + esc(_vocalNotes[noteKey2]) + '</span>' }
                _libLines.push(h3 + '</div>')
            } else { _libLines.push('<div class="lyrics-line">' + (t || '&nbsp;') + '</div>') }
        });
        document.getElementById('view-lyrics').innerHTML = _libLines.join('');
        applyWordMarking('view-lyrics', _vnSrc2, libVocalMode)
    } else {
        document.getElementById('view-lyrics').innerHTML = s.lyrics.split('\n').map(line => {
            const t = semi !== 0 ? transposeLine(line, semi) : line;
            if (/\[[^\]]+\]/.test(t)) {
                let h = '<div class="lyrics-line">' + t.replace(/\[([^\]]+)\]/g, (m, p1) => '<span class="chord">' + displayChord(p1) + '</span>');
                h = h.replace(/\(([^)]+)\)/g, '<span class="lyrics-section">$1</span>');
                h = h.replace(/\s*\{\d+\}/g, '');
                return h + '</div>'
            }
            if (/\([^)]+\)/.test(line)) {
                var _dl = line.replace(/\s*\{\d+\}/g, '');
                return '<div class="lyrics-line">' + _dl.replace(/\(([^)]+)\)/g, '<span class="lyrics-section">$1</span>') + '</div>'
            }
            return '<div class="lyrics-line">' + (line || '&nbsp;') + '</div>'
        }).join('');
    }

    document.getElementById('view-tags').innerHTML = s.tags.map(t => '<span class="tag tag-zinc">' + esc(t) + '</span>').join('') + getSongNoteHtml(s);

    const editBtn = document.querySelector('#page-view .btn-icon[title="Editar"]');
    if (editBtn) editBtn.style.display = canEditSong(s) ? '' : 'none';
    updateStickyOffsets();
    buildSongSectionsBar('view-lyrics', 'view-sections', 'view-sections-title');
    renderMarkModeUI();
}

// ============= MARCAS PERSONALES =============
// Marcas privadas en este dispositivo, separadas por canción y día vocal.
// El formato anterior era songId -> [índices]; se migra de forma perezosa
// copiando esas marcas a Domingo y Lunes para que el usuario no pierda nada.
function getPersonalMarks(songId, day) {
    if (!songId || (day !== 'domingo' && day !== 'lunes')) return [];
    try {
        const all = JSON.parse(localStorage.getItem('marcas_personales') || '{}');
        if (Array.isArray(all[songId])) {
            const legacy = all[songId].map(String);
            all[songId] = { domingo: legacy.slice(), lunes: legacy.slice() };
            localStorage.setItem('marcas_personales', JSON.stringify(all));
        }
        const dayMarks = all[songId] && all[songId][day];
        return Array.isArray(dayMarks) ? dayMarks : [];
    } catch (e) { return [] }
}

function savePersonalMarks(songId, day, indices) {
    if (!songId || (day !== 'domingo' && day !== 'lunes')) return;
    try {
        const all = JSON.parse(localStorage.getItem('marcas_personales') || '{}');
        if (Array.isArray(all[songId])) {
            const legacy = all[songId].map(String);
            all[songId] = { domingo: legacy.slice(), lunes: legacy.slice() };
        }
        const current = all[songId] && typeof all[songId] === 'object' ? { ...all[songId] } : {};
        const cleanIndices = Array.from(new Set((indices || []).map(String)));
        if (cleanIndices.length) current[day] = cleanIndices;
        else delete current[day];
        const hasMarks = ['domingo', 'lunes'].some(d => Array.isArray(current[d]) && current[d].length > 0);
        if (hasMarks) all[songId] = current;
        else delete all[songId];
        localStorage.setItem('marcas_personales', JSON.stringify(all));
    } catch (e) {}
}

// Convierte palabras de la letra en objetivos táctiles. Un toque rápido cambia
// una palabra; mantener pulsado y deslizar pinta varias sin confundir el gesto
// normal de desplazamiento con una selección accidental.
function applyWordMarking(containerId, songId, day) {
    const container = document.getElementById(containerId);
    if (!container || !songId || (day !== 'domingo' && day !== 'lunes')) return;
    const normalizedSongId = String(songId);
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) { textNodes.push(node) }
    let wordIdx = 0;
    textNodes.forEach(tn => {
        if (!tn.nodeValue || !tn.nodeValue.trim()) return;
        const frag = document.createDocumentFragment();
        tn.nodeValue.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return }
            const span = document.createElement('span');
            span.className = 'word-mark';
            span.dataset.w = wordIdx++;
            span.textContent = part;
            frag.appendChild(span);
        });
        tn.parentNode.replaceChild(frag, tn);
    });

    const marks = new Set(getPersonalMarks(normalizedSongId, day).map(String));
    container.querySelectorAll('.word-mark').forEach(sp => {
        if (marks.has(sp.dataset.w)) sp.classList.add('marked');
    });

    let gesture = null;
    function canMark() {
        return markModeActive && markModeSongId === normalizedSongId && markModeDay === day;
    }
    function wordFromTarget(target) {
        const sp = target && target.closest ? target.closest('.word-mark') : null;
        return sp && container.contains(sp) ? sp : null;
    }
    function wordAtPoint(x, y) {
        return wordFromTarget(document.elementFromPoint(x, y));
    }
    function paintWord(sp) {
        if (!gesture || !canMark() || !sp) return;
        const idx = String(sp.dataset.w);
        if (gesture.visited.has(idx)) return;
        gesture.visited.add(idx);
        if (gesture.action === 'add') marks.add(idx);
        else marks.delete(idx);
        sp.classList.toggle('marked', marks.has(idx));
        savePersonalMarks(normalizedSongId, day, Array.from(marks));
    }
    function startGesture(sp, pointerId) {
        if (!canMark() || !sp) return;
        const idx = String(sp.dataset.w);
        gesture = { pointerId: pointerId, action: marks.has(idx) ? 'remove' : 'add', visited: new Set() };
        paintWord(sp);
    }
    function finishGesture(pointerId) {
        if (!gesture || (pointerId !== undefined && gesture.pointerId !== pointerId)) return;
        gesture = null;
    }

    container.onclick = function(e) {
        // Los clics generados por ratón/táctil ya fueron tratados por pointer/touch.
        if (e.detail !== 0 || !canMark()) return;
        const sp = wordFromTarget(e.target);
        if (!sp) return;
        startGesture(sp, 'keyboard');
        finishGesture('keyboard');
    };
    container.onpointerdown = function(e) {
        if (e.pointerType === 'touch' || e.button !== 0 || !canMark()) return;
        const sp = wordFromTarget(e.target);
        if (!sp) return;
        e.preventDefault();
        startGesture(sp, e.pointerId);
        try { container.setPointerCapture(e.pointerId) } catch (err) {}
    };
    container.onpointermove = function(e) {
        if (!gesture || gesture.pointerId !== e.pointerId || e.pointerType === 'touch') return;
        e.preventDefault();
        paintWord(wordAtPoint(e.clientX, e.clientY));
    };
    container.onpointerup = function(e) {
        if (!gesture || gesture.pointerId !== e.pointerId || e.pointerType === 'touch') return;
        finishGesture(e.pointerId);
        try { if (container.hasPointerCapture(e.pointerId)) container.releasePointerCapture(e.pointerId) } catch (err) {}
    };
    container.onpointercancel = function(e) { finishGesture(e.pointerId) };

    const oldTouchHandlers = container._personalMarkTouchHandlers;
    if (oldTouchHandlers) {
        container.removeEventListener('touchstart', oldTouchHandlers.start);
        container.removeEventListener('touchmove', oldTouchHandlers.move);
        container.removeEventListener('touchend', oldTouchHandlers.end);
        container.removeEventListener('touchcancel', oldTouchHandlers.end);
    }
    let touchState = null;
    let touchTimer = null;
    function clearTouchTimer() {
        if (touchTimer) { clearTimeout(touchTimer); touchTimer = null }
    }
    function findTouch(touchList, identifier) {
        for (let i = 0; i < touchList.length; i++) if (touchList[i].identifier === identifier) return touchList[i];
        return null;
    }
    const touchHandlers = {
        start: function(e) {
            if (!canMark() || !e.changedTouches.length) return;
            const touch = e.changedTouches[0];
            const sp = wordFromTarget(e.target);
            if (!sp) return;
            clearTouchTimer();
            touchState = { id: touch.identifier, x: touch.clientX, y: touch.clientY, word: sp, moved: false, painting: false };
            touchTimer = setTimeout(function() {
                if (!touchState || touchState.moved || !canMark()) return;
                touchState.painting = true;
                startGesture(touchState.word, 'touch-' + touchState.id);
            }, 320);
        },
        move: function(e) {
            if (!touchState) return;
            const touch = findTouch(e.touches, touchState.id);
            if (!touch) return;
            const distance = Math.hypot(touch.clientX - touchState.x, touch.clientY - touchState.y);
            if (!touchState.painting && distance > 9) {
                touchState.moved = true;
                clearTouchTimer();
                return; // Un gesto rápido sigue siendo desplazamiento de la letra.
            }
            if (touchState.painting) {
                if (e.cancelable) e.preventDefault();
                paintWord(wordAtPoint(touch.clientX, touch.clientY));
            }
        },
        end: function(e) {
            if (!touchState) return;
            const pointerId = 'touch-' + touchState.id;
            clearTouchTimer();
            if (touchState.painting) finishGesture(pointerId);
            else if (!touchState.moved && canMark()) {
                startGesture(touchState.word, pointerId);
                finishGesture(pointerId);
            }
            touchState = null;
        }
    };
    container.addEventListener('touchstart', touchHandlers.start, { passive: true });
    container.addEventListener('touchmove', touchHandlers.move, { passive: false });
    container.addEventListener('touchend', touchHandlers.end, { passive: true });
    container.addEventListener('touchcancel', touchHandlers.end, { passive: true });
    container._personalMarkTouchHandlers = touchHandlers;
}

function updateMarkModeButton(button, visible, active, day) {
    if (!button) return;
    button.style.display = visible ? '' : 'none';
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
    const dayLabel = day === 'lunes' ? 'Lunes' : 'Domingo';
    const action = active ? 'Listo' : 'Marcar';
    const label = button.querySelector('.hide-mobile');
    if (label) label.textContent = action;
    const accessibleLabel = active ? 'Terminar marcado · ' + dayLabel : 'Marcar palabras · ' + dayLabel;
    button.setAttribute('aria-label', accessibleLabel);
    button.title = accessibleLabel;
}

function renderMarkModeUI() {
    document.body.classList.toggle('mark-mode-active', markModeActive);

    const libSong = songs.find(x => x.id === viewingSongId);
    const libSongId = libSong ? String(libSong.sourceId || libSong.id) : '';
    const libButton = document.getElementById('lib-mark-mode-btn');
    const libVisible = !!(libSongId && libVocalMode);
    const libActive = markModeActive && markModeSurface === 'library' && markModeSongId === libSongId && markModeDay === libVocalMode;
    updateMarkModeButton(libButton, libVisible, libActive, libVocalMode);

    const rep = repertorios.find(x => x.id === viewingRepId);
    const repSong = rep ? rep.canciones.find(x => x.id === viewingRepSongId) : null;
    const repSongId = repSong ? String(repSong.source_song_id || viewingRepSongId) : '';
    const repButton = document.getElementById('rep-mark-mode-btn');
    const validRepDay = repDay === 'domingo' || repDay === 'lunes';
    const repVisible = !!(repSongId && validRepDay && !repShowChords);
    const repActive = markModeActive && markModeSurface === 'repertorio' && markModeSongId === repSongId && markModeDay === repDay;
    updateMarkModeButton(repButton, repVisible, repActive, repDay);
}

function closeMarkMode() {
    markModeActive = false;
    markModeSongId = null;
    markModeDay = null;
    markModeSurface = null;
    renderMarkModeUI();
}

function togglePersonalMarkMode(songId, day, surface) {
    if (!songId || (day !== 'domingo' && day !== 'lunes')) return;
    const normalizedSongId = String(songId);
    if (markModeActive && markModeSongId === normalizedSongId && markModeDay === day && markModeSurface === surface) {
        closeMarkMode();
        return;
    }
    markModeActive = true;
    markModeSongId = normalizedSongId;
    markModeDay = day;
    markModeSurface = surface;
    renderMarkModeUI();
}

function toggleMarkModeLib() {
    const s = songs.find(x => x.id === viewingSongId);
    if (!s || !libVocalMode) return;
    togglePersonalMarkMode(s.sourceId || s.id, libVocalMode, 'library');
}

function toggleMarkModeRep() {
    const r = repertorios.find(x => x.id === viewingRepId);
    const s = r ? r.canciones.find(x => x.id === viewingRepSongId) : null;
    if (!s) return;
    const srcId = s.source_song_id || viewingRepSongId;
    togglePersonalMarkMode(srcId, repDay, 'repertorio');
}

function changeKey(delta) {
    const s = songs.find(x => x.id === viewingSongId);
    if (!s) return;
    const currentIdx = NOTE_MAP[s.currentKey] ?? 0;
    const newIdx = (currentIdx + delta + 12) % 12;
    s.currentKey = useFlats ? FLATS[newIdx] : SHARPS[newIdx];
    if (isOnline) save('cb_songs', songs);
    renderView()
}

function resetKey() {
    const s = songs.find(x => x.id === viewingSongId);
    if (!s) return;
    s.currentKey = s.originalKey;
    if (isOnline) save('cb_songs', songs);
    renderView()
}

const APP_RL_SONG_TYPE = 'App-RL-song';
const APP_RL_LIST_TYPE = 'App-RL-list';
const LEGACY_SONG_TYPE = 'chordbook-song';
const LEGACY_LIST_TYPE = 'chordbook-list';
const INTERNAL_SHARE_EXPIRE_DAYS = 3;

function isSharedSongType(type) { return type === APP_RL_SONG_TYPE || type === LEGACY_SONG_TYPE }
function isSharedListType(type) { return type === APP_RL_LIST_TYPE || type === LEGACY_LIST_TYPE }

function songShareData(songId) {
    return { type: APP_RL_SONG_TYPE, version: 4, id: songId };
}

function listShareData(list) {
    return {
        type: APP_RL_LIST_TYPE,
        version: 4,
        list: {
            name: list.name,
            description: list.description || '',
            songIds: [...new Set(list.songIds || [])]
        }
    };
}

function safeShareFilename(value, prefix) {
    return (prefix || '') + String(value || 'archivo').replace(/[^a-z0-9]/gi, '_').toLowerCase();
}

function exportSong() {
    const s = songs.find(x => x.id === viewingSongId);
    if (!s) return;
    const songId = s.sourceId || s.id;
    const filename = safeShareFilename(s.title) + '.json';
    dlJson(songShareData(songId), filename);
    if (typeof logActivity === 'function') logActivity('song_json_downloaded', { title: s.title, artist: s.artist, type: 'song' }, 'song', songId);
}

function shareSong() {
    const s = songs.find(x => x.id === viewingSongId);
    if (!s) return;
    showShareOptionsModal('song', s.id);
}

function dlJson(d, f) {
    const b = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }),
        u = URL.createObjectURL(b),
        a = document.createElement('a');
    a.href = u;
    a.download = f;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000)
}

function downloadBlob(blob, filename) {
    const u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000)
}

function closeShareModals() {
    ['share-options-modal', 'internal-share-modal', 'external-song-share-modal', 'shared-list-preview-modal'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.remove();
    });
    // Libera el Blob/File preparado si el usuario cancela o cambia de modal.
    if (typeof externalShareState !== 'undefined') externalShareState = null;
}

function shareModalShell(id, title, body) {
    closeShareModals();
    const modal = document.createElement('div');
    modal.id = id;
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.78);z-index:10000;display:flex;align-items:flex-end;justify-content:center;padding:12px';
    modal.innerHTML = '<div style="background:#18181b;border:1px solid rgba(63,63,70,.7);border-radius:16px;width:100%;max-width:520px;max-height:88vh;overflow-y:auto;padding:18px">'
        + '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px"><div style="font-size:1rem;font-weight:700;color:#fff">' + title + '</div><button class="btn-icon" onclick="closeShareModals()" style="color:#a1a1aa">×</button></div>'
        + body + '</div>';
    document.body.appendChild(modal);
    return modal;
}

function showShareOptionsModal(kind, id) {
    const isSong = kind === 'song';
    const target = isSong ? songs.find(x => x.id === id) : lists.find(x => x.id === id);
    if (!target) return;
    const targetId = String(id).replace(/'/g, "\\'");
    const title = isSong ? 'Compartir canción' : 'Compartir lista';
    let body = '<div style="display:flex;flex-direction:column;gap:8px">'
        + '<button class="btn btn-amber" style="width:100%;justify-content:flex-start;padding:13px" onclick="showInternalShareModal(\'' + kind + '\',\'' + targetId + '\')">'
        + (isSong ? '👥 Compartir con usuarios de App-RL' : '👥 Compartir lista con usuarios de App-RL') + '</button>'
        + '<button class="btn btn-zinc" style="width:100%;justify-content:flex-start;padding:13px" onclick="closeShareModals();' + (isSong ? 'exportSong()' : 'exportList(\'' + targetId + '\')') + '">📄 Descargar ' + (isSong ? 'canción' : 'lista') + ' .json</button>';
    if (isSong && viewReturnTo !== 'listview') {
        body += '<button class="btn btn-zinc" style="width:100%;justify-content:flex-start;padding:13px" onclick="showExternalSongShareModal(\'' + targetId + '\')">🌐 Compartir fuera de App-RL</button>';
    }
    body += '<div style="font-size:.7rem;line-height:1.45;color:#71717a;margin-top:6px">'
        + (isSong ? 'El compartir externo está disponible para canciones desde Biblioteca. El archivo JSON es para importar en App-RL.' : 'Las listas se comparten dentro de App-RL o como archivo JSON; desde aquí no se envía audio.')
        + '</div></div>';
    shareModalShell('share-options-modal', title, body);
}

let shareUsersCache = null;
let shareUsersCacheUserId = null;
let shareUserSelections = {};
let shareModalContext = null;
let externalShareState = null;

async function loadShareUsers() {
    if (shareUsersCache && shareUsersCacheUserId === (currentUser && currentUser.id)) return shareUsersCache;
    const { data, error } = await supabaseClient.from('profiles').select('username,nombre,apellido').order('nombre', { ascending: true });
    if (error) throw error;
    (data || []).forEach(u => { u.id = u.username; });
    shareUsersCache = (data || []).filter(u => currentUser && u.id !== currentUser.id);
    shareUsersCacheUserId = currentUser ? currentUser.id : null;
    return shareUsersCache;
}

function renderShareUserList() {
    const container = document.getElementById('share-users-list');
    const search = (document.getElementById('share-users-search')?.value || '').trim().toLowerCase();
    if (!container || !shareModalContext) return;
    const users = (shareUsersCache || []).filter(u => {
        const name = (((u.nombre || '') + ' ' + (u.apellido || '') + ' ' + (u.id || '')).toLowerCase());
        return !search || name.includes(search);
    });
    if (users.length === 0) {
        container.innerHTML = '<div style="padding:16px;text-align:center;color:#71717a;font-size:.8rem">No se encontraron usuarios.</div>';
        return;
    }
    container.innerHTML = users.map(u => {
        const fullName = ((u.nombre || '') + ' ' + (u.apellido || '')).trim() || u.id;
        const checked = shareUserSelections[u.id] ? ' checked' : '';
        return '<label style="display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid rgba(63,63,70,.35);cursor:pointer">'
            + '<input type="checkbox" value="' + esc(u.id) + '" onchange="toggleShareUser(\'' + String(u.id).replace(/'/g, "\\'") + '\',this.checked)"' + checked + ' style="width:17px;height:17px;accent-color:#f59e0b">'
            + '<span style="min-width:0"><strong style="display:block;color:#e4e4e7;font-size:.82rem">' + esc(fullName) + '</strong><span style="color:#71717a;font-size:.7rem">@' + esc(u.id) + '</span></span></label>';
    }).join('');
}

function toggleShareUser(id, checked) {
    if (checked) shareUserSelections[id] = true;
    else delete shareUserSelections[id];
    const count = document.getElementById('share-selected-count');
    if (count) count.textContent = Object.keys(shareUserSelections).length + ' seleccionados';
}

async function showInternalShareModal(kind, id) {
    closeShareModals();
    if (!currentUser || !supabaseReady || blockIfOffline()) return;
    shareModalContext = { kind: kind, id: id };
    shareUserSelections = {};
    try {
        await loadShareUsers();
        const target = kind === 'song' ? songs.find(x => x.id === id) : lists.find(x => x.id === id);
        if (!target) return;
        const title = kind === 'song' ? target.title : target.name;
        const body = '<div style="font-size:.78rem;color:#a1a1aa;margin-bottom:10px">Comparte <strong style="color:#fff">' + esc(title) + '</strong> con uno o varios usuarios registrados.</div>'
            + '<input id="share-users-search" class="input" placeholder="Buscar por nombre o usuario..." oninput="renderShareUserList()" style="margin-bottom:10px">'
            + '<div id="share-users-list" style="max-height:42vh;overflow-y:auto;border:1px solid rgba(63,63,70,.45);border-radius:10px;padding:0 10px"></div>'
            + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px"><span id="share-selected-count" style="font-size:.72rem;color:#a1a1aa">0 seleccionados</span><div style="display:flex;gap:8px"><button class="btn btn-zinc" onclick="closeShareModals()">Cancelar</button><button class="btn btn-amber" onclick="submitInternalShare()">Enviar</button></div></div>';
        shareModalShell('internal-share-modal', kind === 'song' ? 'Compartir canción' : 'Compartir lista', body);
        renderShareUserList();
    } catch (e) {
        showNotification('No se pudieron cargar los usuarios: ' + e.message, 'error');
    }
}

async function submitInternalShare() {
    if (!shareModalContext || !currentUser || !supabaseReady || blockIfOffline()) return;
    const selectedIds = Object.keys(shareUserSelections);
    if (selectedIds.length === 0) { showNotification('Selecciona al menos un usuario.', 'error'); return; }
    const kind = shareModalContext.kind;
    const id = shareModalContext.id;
    const target = kind === 'song' ? songs.find(x => x.id === id) : lists.find(x => x.id === id);
    if (!target) return;
    const recipientMap = {};
    (shareUsersCache || []).forEach(u => { recipientMap[u.id] = u; });
    const now = Date.now();
    const senderName = currentUser.nombre ? currentUser.nombre + ' ' + (currentUser.apellido || '') : currentUser.id;
    let itemId = id;
    let payload = {};
    let title = kind === 'song' ? target.title : target.name;
    if (kind === 'song') {
        itemId = target.sourceId || target.id;
        payload = { songId: itemId };
        if (target.needsCloudSync && typeof syncSongsToCloud === 'function') {
            try { await syncSongsToCloud() } catch (e) { showNotification('No se pudo sincronizar la canción antes de compartir: ' + e.message, 'error'); return; }
        }
    } else {
        payload = { name: target.name, description: target.description || '', songIds: [...new Set(target.songIds || [])] };
    }
    const batchId = genId();
    const rows = selectedIds.map(recipientId => ({
        id: genId(),
        batch_id: batchId,
        sender_id: currentUser.id,
        sender_name: senderName,
        recipient_id: recipientId,
        item_type: kind,
        item_id: itemId,
        title: title,
        payload: payload,
        status: 'pending',
        created_at: now,
        expires_at: now + INTERNAL_SHARE_EXPIRE_DAYS * 24 * 60 * 60 * 1000
    }));
    try {
        const { error } = await supabaseClient.from('app_shared_items').insert(rows);
        if (error) throw error;
        rows.forEach(row => {
            const recipient = recipientMap[row.recipient_id];
            if (typeof logActivity === 'function') logActivity(kind === 'song' ? 'song_shared_internal' : 'list_shared_internal', {
                title: title,
                targetUser: row.recipient_id,
                targetUserName: recipient ? (((recipient.nombre || '') + ' ' + (recipient.apellido || '')).trim() || recipient.id) : row.recipient_id,
                type: kind,
                batchId: batchId
            }, kind, itemId);
        });
        closeShareModals();
        showNotification((kind === 'song' ? 'Canción' : 'Lista') + ' compartida con ' + rows.length + ' usuario' + (rows.length === 1 ? '' : 's'), 'success');
    } catch (e) {
        showNotification('No se pudo compartir: ' + e.message, 'error');
    }
}

function buildPlainSongLyrics(song) {
    const plain = String(song.lyrics || '').split(/\r?\n/).map(line => line.replace(/\[[^\]]+\]/g, '').replace(/[ \t]{2,}/g, ' ').trim()).filter(line => line.length > 0).join('\n');
    return '🎵 ' + song.title + '\n' + (song.artist ? 'Artista: ' + song.artist + '\n' : '') + 'Tono original: ' + (song.originalKey || '—') + '\n\n' + (plain || '(Sin letra)');
}

function buildChordSongLyrics(song) {
    const semitones = getS(song.originalKey, song.currentKey);
    const chorded = String(song.lyrics || '').split(/\r?\n/).map(line => {
        const transposed = transposeLine(line, semitones);
        return transposed.replace(/\s*\{\d+\}/g, '').trim();
    }).filter(line => line.length > 0).join('\n');
    return '🎵 ' + song.title + '\n' + (song.artist ? 'Artista: ' + song.artist + '\n' : '') + 'Tono: ' + (song.currentKey || song.originalKey || '—') + '\n\n' + (chorded || '(Sin letra)');
}

function externalShareTypeLabel(type) {
    if (type === 'lyrics_plain') return 'Letra sin acordes';
    if (type === 'lyrics_chords') return 'Letra con acordes';
    if (type === 'audio_song') return 'Audio de canción';
    if (type === 'audio_sequence') return 'Audio de secuencia';
    return 'Contenido';
}

function externalShareTypeIsAudio(type) {
    return type === 'audio_song' || type === 'audio_sequence';
}

function externalShareTypeAudioColumn(type) {
    if (type === 'audio_song') return 'audio_original_url';
    if (type === 'audio_sequence') return 'audio_url';
    return null;
}

function externalShareOptionHtml(type, label, available, checked) {
    const color = available ? '#e4e4e7' : '#71717a';
    return '<label style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid rgba(63,63,70,.35);color:' + color + ';font-size:.82rem">'
        + '<input type="radio" name="external-share-type" value="' + type + '" onchange="selectExternalShareType(this.value)"' + (checked ? ' checked' : '') + (available ? '' : ' disabled') + ' style="width:17px;height:17px;accent-color:#f59e0b">'
        + label + '</label>';
}

function externalAudioFilename(song, contentType, audioType) {
    const match = String(contentType || '').match(/audio\/([a-z0-9.+-]+)/i);
    let ext = match ? match[1].toLowerCase().replace('mpeg', 'mp3').replace('x-m4a', 'm4a') : '';
    if (ext === 'mp4') ext = 'm4a';
    if (!['mp3', 'm4a', 'wav', 'aac', 'ogg', 'webm', 'flac'].includes(ext)) ext = 'mp3';
    const suffix = audioType === 'audio_sequence' ? '-secuencia' : '-cancion';
    return safeShareFilename(song.title, '') + suffix + '.' + ext;
}

async function fetchSongAudioFile(song, audioType) {
    const col = externalShareTypeAudioColumn(audioType);
    const url = col ? normalizeVocalAudioUrl(song[col]) : null;
    if (!url) throw new Error('La canción no tiene ' + externalShareTypeLabel(audioType).toLowerCase() + ' vinculado.');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);
    try {
        // Los audios almacenados en el Worker de R2 requieren el mismo header
        // de aplicación que el resto de llamadas al Worker. Para URLs públicas
        // de Supabase se mantiene fetch normal.
        const request = url.indexOf(R2_WORKER_URL + '/') === 0
            ? r2Fetch(url, { signal: controller.signal })
            : fetch(url, { signal: controller.signal });
        const response = await request;
        if (!response.ok) throw new Error('El servidor no permitió descargar el audio (' + response.status + ').');
        const blob = await response.blob();
        if (!blob || blob.size === 0) throw new Error('El servidor devolvió un audio vacío.');
        return new File([blob], externalAudioFilename(song, blob.type, audioType), { type: blob.type || 'audio/mpeg' });
    } catch (e) {
        if (e && e.name === 'AbortError') throw new Error('La descarga del audio tardó demasiado.');
        throw e;
    } finally {
        clearTimeout(timeoutId);
    }
}

function selectedExternalShareType() {
    const selected = document.querySelector('input[name="external-share-type"]:checked');
    return selected ? selected.value : '';
}

function updateExternalShareUi() {
    const state = externalShareState;
    const submitBtn = document.getElementById('external-share-submit');
    const statusEl = document.getElementById('external-share-status');
    if (!state || !submitBtn) return;
    const selectedType = state.selectedType || selectedExternalShareType();
    const isAudio = externalShareTypeIsAudio(selectedType);
    const audioReady = isAudio && state.audioType === selectedType && !!state.audioFile;

    submitBtn.disabled = false;
    submitBtn.style.opacity = '1';
    submitBtn.title = isAudio && !audioReady ? 'El audio todavía se está preparando.' : '';
    if (!statusEl) return;

    if (!isAudio) {
        statusEl.textContent = externalShareTypeLabel(selectedType) + ' se enviará como texto al selector de aplicaciones.';
        statusEl.style.color = '#71717a';
    } else if (state.audioLoading && state.audioLoadingType === selectedType) {
        statusEl.textContent = 'Preparando ' + externalShareTypeLabel(selectedType).toLowerCase() + '...';
        statusEl.style.color = '#fbbf24';
    } else if (state.audioError && state.audioErrorType === selectedType) {
        statusEl.textContent = 'No se pudo preparar ' + externalShareTypeLabel(selectedType).toLowerCase() + '. Puedes elegir otra opción.';
        statusEl.style.color = '#f87171';
    } else if (audioReady) {
        statusEl.textContent = externalShareTypeLabel(selectedType) + ' listo. Se compartirá un solo archivo.';
        statusEl.style.color = '#4ade80';
    }
}

function selectExternalShareType(type) {
    const state = externalShareState;
    if (!state || !type) return;
    state.selectedType = type;
    state.audioFile = null;
    state.audioType = null;
    state.audioError = null;
    state.audioErrorType = null;
    state.audioLoading = false;
    state.audioLoadingType = null;
    state.prepareToken = (state.prepareToken || 0) + 1;
    if (externalShareTypeIsAudio(type)) {
        prepareExternalSongAudio(state.songId, type);
    } else {
        updateExternalShareUi();
    }
}

async function prepareExternalSongAudio(id, audioType) {
    const state = externalShareState;
    const song = songs.find(x => x.id === id);
    const col = externalShareTypeAudioColumn(audioType);
    if (!state || state.songId !== id || !song || !col || !song[col]) return;
    const token = (state.prepareToken || 0) + 1;
    state.prepareToken = token;
    state.audioFile = null;
    state.audioType = null;
    state.audioLoading = true;
    state.audioLoadingType = audioType;
    state.audioError = null;
    state.audioErrorType = null;
    updateExternalShareUi();
    try {
        const file = await fetchSongAudioFile(song, audioType);
        if (!externalShareState || externalShareState.songId !== id || externalShareState.prepareToken !== token || externalShareState.selectedType !== audioType) return;
        state.audioFile = file;
        state.audioType = audioType;
        state.audioLoading = false;
        state.audioLoadingType = null;
        state.audioError = null;
        state.audioErrorType = null;
    } catch (e) {
        if (!externalShareState || externalShareState.songId !== id || externalShareState.prepareToken !== token || externalShareState.selectedType !== audioType) return;
        state.audioLoading = false;
        state.audioLoadingType = null;
        state.audioError = e;
        state.audioErrorType = audioType;
        const audioInput = document.querySelector('input[name="external-share-type"][value="' + audioType + '"]');
        if (audioInput) audioInput.disabled = true;
    }
    updateExternalShareUi();
}

function showExternalSongShareModal(id) {
    closeShareModals();
    if (viewReturnTo === 'listview') {
        showNotification('El compartir externo solo está disponible desde Biblioteca.', 'error');
        return;
    }
    const song = songs.find(x => x.id === id);
    if (!song) return;
    const body = '<div style="font-size:.78rem;color:#a1a1aa;margin-bottom:12px">Comparte <strong style="color:#fff">' + esc(song.title) + '</strong> con personas que no tienen cuenta en App-RL.</div>'
        + '<div style="font-size:.76rem;color:#a1a1aa;margin-bottom:4px">Elige un solo tipo de contenido:</div>'
        + externalShareOptionHtml('lyrics_plain', 'Letra sin acordes', true, true)
        + externalShareOptionHtml('lyrics_chords', 'Letra con acordes', true, false)
        + externalShareOptionHtml('audio_song', 'Audio de canción', !!song.audio_original_url, false)
        + externalShareOptionHtml('audio_sequence', 'Audio de secuencia', !!song.audio_url, false)
        + '<div id="external-share-status" style="font-size:.7rem;color:#71717a;margin-top:10px"></div>'
        + '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn btn-zinc" onclick="closeShareModals()">Cancelar</button><button id="external-share-submit" class="btn btn-amber" onclick="submitExternalSongShare(\'' + String(id).replace(/'/g, "\\'") + '\')">Compartir</button></div>';
    shareModalShell('external-song-share-modal', 'Compartir fuera de App-RL', body);
    externalShareState = {
        songId: id,
        selectedType: 'lyrics_plain',
        audioFile: null,
        audioType: null,
        audioLoading: false,
        audioLoadingType: null,
        audioError: null,
        audioErrorType: null,
        prepareToken: 0
    };
    updateExternalShareUi();
}

async function submitExternalSongShare(id) {
    const song = songs.find(x => x.id === id);
    const state = externalShareState && externalShareState.songId === id ? externalShareState : null;
    if (!song || !state) return;
    const selectedType = state.selectedType || selectedExternalShareType();
    if (!selectedType) { showNotification('Selecciona un tipo de contenido.', 'error'); return; }
    const isAudio = externalShareTypeIsAudio(selectedType);
    if (isAudio && (!state.audioFile || state.audioType !== selectedType)) {
        showNotification(state.audioLoading ? 'El audio todavía se está preparando.' : 'No se pudo preparar el audio seleccionado.', 'error');
        return;
    }

    const audioFile = isAudio ? state.audioFile : null;
    const text = selectedType === 'lyrics_plain'
        ? buildPlainSongLyrics(song)
        : selectedType === 'lyrics_chords'
            ? buildChordSongLyrics(song)
            : '🎵 ' + song.title + (song.artist ? ' - ' + song.artist : '');
    const shareData = { title: song.title + ' - App-RL-song', text: text };
    let attached = false;
    if (audioFile && typeof navigator.canShare === 'function') {
        try {
            if (navigator.canShare({ files: [audioFile] })) {
                shareData.files = [audioFile];
                attached = true;
            }
        } catch (e) { attached = false; }
    }
    let status = attached ? 'attached' : (audioFile ? 'downloaded_fallback' : 'text');
    closeShareModals();
    try {
        // No hay ningún await antes de esta llamada: el toque final conserva
        // la activación de usuario necesaria para abrir el selector Android.
        if (typeof navigator.share === 'function') {
            await navigator.share(shareData);
            status = attached ? 'shared' : (audioFile ? 'shared_audio_fallback' : 'shared');
            if (audioFile && !attached) {
                downloadBlob(audioFile, audioFile.name);
                showNotification('El audio se descargó porque este navegador no permite adjuntarlo al compartir.', 'success');
            }
        } else {
            if (!audioFile && navigator.clipboard) {
                try { await navigator.clipboard.writeText(text); } catch (clipboardError) {}
            }
            if (audioFile) downloadBlob(audioFile, audioFile.name);
            showNotification(audioFile ? 'El audio se descargó.' : 'Texto copiado.', 'success');
        }
        if (typeof logActivity === 'function') logActivity('song_shared_external', { title: song.title, content: selectedType, status: status, origin: 'library', attached: attached }, 'song', song.sourceId || song.id);
    } catch (e) {
        const cancelled = e && e.name === 'AbortError';
        if (typeof logActivity === 'function') logActivity('song_shared_external', { title: song.title, content: selectedType, status: cancelled ? 'cancelled' : 'error', origin: 'library', attached: attached }, 'song', song.sourceId || song.id);
        if (!cancelled) showNotification('No se pudo completar el compartir: ' + (e.message || e), 'error');
    }
}

// ============= INTERNAL USER SHARE =============

// ============= LIST FUNCTIONS =============
function renderLists() {
    document.getElementById('list-count').textContent = lists.length + ' listas';
    const c = document.getElementById('list-list');
    if (lists.length === 0) {
        c.innerHTML = '<div class="empty"><div class="empty-icon"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#52525b" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/></svg></div><h2>Sin listas aún</h2><p>Crea listas para organizar tus canciones</p><button class="btn btn-amber" onclick="showNewListForm()">Crear primera lista</button></div>';
        return
    }
    c.innerHTML = lists.map(l => {
        const sc = l.songIds.length;
        return '<div class="card" onclick="viewList(\'' + l.id + '\')" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between"><div style="flex:1"><div class="card-title"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/></svg> ' + esc(l.name) + '</div>' + (l.description ? '<p style="font-size:.7rem;color:#71717a;margin-left:20px">' + esc(l.description) + '</p>' : '') + '<div style="display:flex;gap:6px;margin-top:6px;margin-left:20px"><span class="tag-list"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> ' + sc + ' canciones</span></div></div><div style="display:flex;gap:2px"><button class="btn-icon" onclick="event.stopPropagation();shareList(\'' + l.id + '\')" title="Exportar / Compartir"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg></button><button class="btn-icon btn-icon-red" onclick="event.stopPropagation();confirmDeleteList(\'' + l.id + '\')" title="Eliminar"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></div></div></div>';
    }).join('');
}

function showNewListForm() {
    if (blockIfOffline()) return;
    document.getElementById('new-list-form').classList.remove('hidden');
    document.getElementById('input-list-name').focus()
}

function hideNewListForm() {
    document.getElementById('new-list-form').classList.add('hidden');
    document.getElementById('input-list-name').value = '';
    document.getElementById('input-list-desc').value = ''
}

function createList() {
    if (blockIfOffline()) return;
    const n = document.getElementById('input-list-name').value.trim();
    if (!n) return;
    lists.unshift({ id: genId(), name: n, description: document.getElementById('input-list-desc').value.trim(), songIds: [], createdAt: Date.now(), updatedAt: Date.now() });
    save('cb_lists', lists);
    hideNewListForm();
    renderLists()
}

function confirmDeleteList(id) {
    if (blockIfOffline()) return;
    if (confirm('¿Eliminar esta lista?')) { lists = lists.filter(l => l.id !== id);
        save('cb_lists', lists);
        renderLists() }
}

function exportList(id) {
    const l = lists.find(x => x.id === id);
    if (!l) return;
    const data = listShareData(l);
    const filename = 'lista-' + safeShareFilename(l.name) + '.json';
    dlJson(data, filename);
    if (typeof logActivity === 'function') logActivity('list_json_downloaded', { title: l.name, type: 'list', songCount: [...new Set(l.songIds || [])].length }, 'list', l.id);
}


function shareList(id) {
    const l = lists.find(x => x.id === id);
    if (!l) return;
    showShareOptionsModal('list', id);
}

function shareCurrentList() { shareList(viewingListId) }

function viewList(id) { viewingListId = id;
    listNavIndex = 0;
    showPage('listview') }

function renderListView() {
    const l = lists.find(x => x.id === viewingListId);
    if (!l) return;

    const listSongs = l.songIds.map(sid => songs.find(s => s.id === sid)).filter(Boolean);
    const missingSongs = l.songIds.filter(sid => !songs.find(s => s.id === sid));

    // El indicador de importación pendiente debe desaparecer cuando todas las
    // canciones ya están en la biblioteca. Esto también corrige listas que
    // conservaron pendingImport=true después de una sincronización exitosa.
    if (l.pendingImport && missingSongs.length === 0) {
        if (isOnline) {
            l.pendingImport = false;
            save('cb_lists', lists);
        }
    }
    const showPendingBanner = !!l.pendingImport && missingSongs.length > 0;
    if (showPendingBanner) {
        const banner = document.getElementById('pending-import-banner');
        if (!banner) {
            const container = document.getElementById('listview-songs');
            if (container) {
                const b = document.createElement('div');
                b.id = 'pending-import-banner';
                b.style.cssText = 'margin-bottom:12px;padding:10px 14px;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.3);border-radius:8px;font-size:.8rem;color:#fbbf24;display:flex;align-items:center;gap:10px';
                b.innerHTML = '<span style="font-size:20px">📋</span><span>Esta lista tiene canciones que no están en tu biblioteca. <strong>Puedes añadirlas una por una</strong> usando los botones de abajo.</span>';
                container.parentNode.insertBefore(b, container);
            }
        }
    } else {
        const banner = document.getElementById('pending-import-banner');
        if (banner) banner.remove();
    }

    document.getElementById('listview-header').innerHTML = '<div style="display:flex;align-items:center;gap:10px"><div style="width:36px;height:36px;background:rgba(245,158,11,.2);border-radius:10px;display:flex;align-items:center;justify-content:center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></div><div><h1 style="font-size:1.1rem;font-weight:700;color:#fff">' + esc(l.name) + '</h1>' + (l.description ? '<p style="font-size:.7rem;color:#71717a">' + esc(l.description) + '</p>' : '') + '<p style="font-size:.7rem;color:#71717a">' + listSongs.length + ' canciones</p></div></div>';

    const mc = document.getElementById('listview-missing');
    if (missingSongs.length > 0) {
        resolveMissingListSongs(missingSongs);
        mc.innerHTML = '<div class="missing-songs"><div class="missing-songs-title">⚠ ' + missingSongs.length + ' canciones no están en tu biblioteca</div>' + missingSongs.map(sid => {
            const preview = cloudSongPreviewCache[sid];
            if (preview === undefined) {
                return '<div class="missing-song-item"><span>Buscando canción...</span></div>';
            } else if (preview) {
                return '<div class="missing-song-item"><span>' + esc(preview.title || 'Sin título') + ' — ' + esc(preview.artist || 'Desconocido') + (preview.createdBy ? ' <span style="color:#71717a">(Creado por ' + esc(preview.createdBy) + ')</span>' : '') + '</span><div style="display:flex;gap:6px"><button class="missing-song-add" style="background:transparent;border:1px solid #f59e0b;color:#f59e0b" onclick="showCloudSongPreviewModal(\'' + sid + '\')">Ver</button><button class="missing-song-add" onclick="addCloudSongToLibraryFromList(\'' + l.id + '\',\'' + sid + '\')">Añadir a mi biblioteca</button></div></div>';
            } else {
                return '<div class="missing-song-item"><span>Canción no encontrada (nadie la tiene guardada)</span></div>';
            }
        }).join('') + '</div>';
    } else { mc.innerHTML = '' }

    const container = document.getElementById('listview-songs');
    if (listSongs.length === 0) {
        container.innerHTML = '<div class="empty"><div class="empty-icon"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#52525b" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></div><h2>Lista vacía</h2><p>Añade canciones desde la biblioteca</p><button class="btn btn-amber" onclick="showPage(\'library\')">Ir a biblioteca</button></div>';
        return
    }
    container.innerHTML = listSongs.map(s => {
        const pv = s.lyrics.split('\n').slice(0, 3).join(' / ');
        return '<div class="card" onclick="viewSongFromList(\'' + s.id + '\')" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:8px"><div style="flex:1;min-width:0"><div class="card-title"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> ' + esc(s.title) + '</div><div class="card-artist">' + esc(s.artist) + '</div><div class="card-preview">' + esc(pv) + '</div><div class="card-meta"><span class="tag tag-key">' + dn(s.originalKey) + '</span>' + s.tags.slice(0, 2).map(t => '<span class="tag tag-zinc">' + esc(t) + '</span>').join('') + '</div></div><button class="btn-icon btn-icon-red" onclick="event.stopPropagation();removeFromList(\'' + s.id + '\')" title="Quitar" style="align-self:flex-start"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div></div>';
    }).join('');
}

function listNav(dir) {
    const l = lists.find(x => x.id === viewingListId);
    if (!l) return;
    const listSongs = l.songIds.map(sid => songs.find(s => s.id === sid)).filter(Boolean);
    const newIdx = listNavIndex + dir;
    if (newIdx >= 0 && newIdx < listSongs.length) {
        closeMarkMode();
        libVocalMode = null;
        listNavIndex = newIdx;
        viewingSongId = listSongs[newIdx].id;
        viewReturnTo = 'listview';
        window.scrollTo(0, 0);
        showPage('view')
    }
}

function viewNav(dir) { listNav(dir) }

function viewSongFromList(id) {
    const l = lists.find(x => x.id === viewingListId);
    if (l) { listNavIndex = l.songIds.indexOf(id); if (listNavIndex === -1) listNavIndex = 0 }
    closeMarkMode();
    libVocalMode = null;
    viewingSongId = id;
    viewReturnTo = 'listview';
    showPage('view')
}

function removeFromList(sid) {
    if (blockIfOffline()) return;
    const l = lists.find(x => x.id === viewingListId);
    if (!l) return;
    l.songIds = l.songIds.filter(id => id !== sid);
    save('cb_lists', lists);
    renderListView()
}

function toggleListPicker() {
    document.getElementById('view-list-picker').classList.toggle('hidden');
    renderListPicker()
}

function renderListPicker() {
    const s = songs.find(x => x.id === viewingSongId);
    if (!s) return;
    const p = document.getElementById('view-list-picker');
    if (lists.length === 0) { p.innerHTML = '<div class="list-picker-title">No hay listas creadas</div>'; return }
    p.innerHTML = '<div class="list-picker-title">Añadir a lista:</div><div style="display:flex;flex-wrap:wrap;gap:6px">' + lists.map(l => {
        const isIn = l.songIds.includes(s.id);
        return '<button class="list-chip ' + (isIn ? 'in' : 'out') + '" onclick="toggleSongInList(\'' + l.id + '\')">' + (isIn ? '✓ ' : '') + esc(l.name) + '</button>'
    }).join('') + '</div>'
}

function toggleSongInList(lid) {
    if (blockIfOffline()) return;
    const l = lists.find(x => x.id === lid),
        s = songs.find(x => x.id === viewingSongId);
    if (!l || !s) return;
    if (l.songIds.includes(s.id)) { l.songIds = l.songIds.filter(id => id !== s.id) } else { l.songIds.push(s.id) }
    save('cb_lists', lists);
    renderListPicker();
    renderView()
}

// ============= CLOUD SONG RESOLVE FUNCTIONS =============
async function resolveMissingListSongs(ids) {
    const toFetch = ids.filter(id => cloudSongPreviewCache[id] === undefined);
    if (toFetch.length === 0) return;
    if (!supabaseReady) { toFetch.forEach(id => cloudSongPreviewCache[id] = null);
        renderListView(); return }
    try {
        // Con songs, se pide directo por los IDs que faltan (antes había que
        // bajar hasta 10.000 filas de user_songs para encontrar una canción).
        const { data: matches, error } = await supabaseClient.from('songs').select('*').in('id', toFetch);
        const byId = {};
        if (!error && matches) {
            matches.forEach(r => {
                byId[r.id] = {
                    id: r.id, sourceId: r.id, title: r.title, artist: r.artist,
                    lyrics: r.lyrics || '', originalKey: r.original_key, tags: [],
                    tempo: r.tempo || 0, compas: r.compas || '',
                    audio_url: r.audio_url ? normalizeVocalAudioUrl(r.audio_url) : null,
                    audio_original_url: r.audio_original_url ? normalizeVocalAudioUrl(r.audio_original_url) : null,
                    createdAt: r.created_at, createdBy: r.created_by || '', createdById: r.created_by_id || ''
                };
            });
        }
        toFetch.forEach(id => { cloudSongPreviewCache[id] = byId[id] || null });
    } catch (e) { console.error('resolveMissingListSongs error:', e);
        toFetch.forEach(id => cloudSongPreviewCache[id] = null) }
    renderListView();
}

async function addCloudSongToLibraryFromList(listId, songId) {
    if (blockIfOffline()) return;
    const preview = cloudSongPreviewCache[songId];
    if (!preview) { alert('No se pudo obtener esta canción.'); return }
    const existing = songs.find(x => (x.sourceId || x.id) === songId);
    if (existing) {
        if (mergeSongAudioFields(existing, preview.audio_url, preview.audio_original_url)) save('cb_songs', songs);
    } else {
        songs.push({
            id: songId,
            sourceId: preview.sourceId || songId,
            sourceType: 'lista',
            title: preview.title || 'Sin título',
            artist: preview.artist || 'Desconocido',
            lyrics: preview.lyrics || '',
            originalKey: preview.originalKey || 'C',
            currentKey: preview.originalKey || 'C',
            tags: preview.tags || [],
            tempo: preview.tempo || 0,
            compas: preview.compas || '',
            audio_url: preview.audio_url ? normalizeVocalAudioUrl(preview.audio_url) : null,
            audio_original_url: preview.audio_original_url ? normalizeVocalAudioUrl(preview.audio_original_url) : null,
            createdAt: preview.createdAt || Date.now(),
            updatedAt: Date.now(),
            createdBy: preview.createdBy || '',
            createdById: preview.createdById || ''
        });
        save('cb_songs', songs);
    }

    const targetList = listId ? lists.find(list => list.id === listId) : null;
    if (targetList && targetList.pendingImport && targetList.songIds.every(id => songs.some(song => song.id === id))) {
        targetList.pendingImport = false;
        save('cb_lists', lists);
    }
    // También se usa desde el catálogo de Admin (listId vacío): en ese caso
    // solo se crea el enlace personal, nunca se comparte la canción.
    if (currentUser && supabaseReady) await syncSongsToCloud();
    if (document.getElementById('page-library')?.classList.contains('active')) renderLibrary();
    if (document.getElementById('page-listview')?.classList.contains('active')) renderListView();
    if (viewingSongId === songId && document.getElementById('page-view')?.classList.contains('active')) await renderView();
}

// ============= IMPORT FUNCTIONS =============
function sharedSongIds(data) {
    if (!data) return [];
    const ids = [];
    if (data.id || data.songId) ids.push(data.id || data.songId);
    if (Array.isArray(data.songs)) {
        data.songs.forEach(s => { if (s && s.id) ids.push(s.id) });
    }
    return [...new Set(ids.filter(Boolean))];
}

function sharedListSongIds(data) {
    if (!data) return [];
    const ids = data.list && Array.isArray(data.list.songIds) ? data.list.songIds : (Array.isArray(data.songIds) ? data.songIds : []);
    const fallback = ids.length === 0 && Array.isArray(data.songs) ? data.songs.map(s => s && s.id).filter(Boolean) : ids;
    return [...new Set(fallback.filter(Boolean))];
}

async function fetchCanonicalSongsByIds(ids) {
    const uniqueIds = [...new Set((ids || []).filter(Boolean))];
    if (!supabaseReady || !supabaseClient || !currentUser) throw new Error('Debes iniciar sesión y tener conexión para consultar songs.');
    if (uniqueIds.length === 0) return [];
    const { data, error } = await supabaseClient.from('songs').select('*').in('id', uniqueIds);
    if (error) throw error;
    return data || [];
}

function mergeSongAudioFields(song, audioUrl, audioOriginalUrl) {
    if (!song) return false;
    let changed = false;
    const normalizedAudio = audioUrl ? normalizeVocalAudioUrl(audioUrl) : null;
    const normalizedOriginal = audioOriginalUrl ? normalizeVocalAudioUrl(audioOriginalUrl) : null;
    if (normalizedAudio && song.audio_url !== normalizedAudio) {
        song.audio_url = normalizedAudio;
        changed = true;
    }
    if (normalizedOriginal && song.audio_original_url !== normalizedOriginal) {
        song.audio_original_url = normalizedOriginal;
        changed = true;
    }
    return changed;
}

function canonicalSongToLocal(row, sourceType) {
    const key = row.original_key || 'C';
    return {
        id: row.id,
        sourceId: row.id,
        sourceType: sourceType || 'imported',
        title: row.title || 'Sin título',
        artist: row.artist || 'Desconocido',
        lyrics: row.lyrics || '',
        originalKey: key,
        currentKey: key,
        tags: [],
        tempo: row.tempo || 0,
        compas: row.compas || '',
        audio_url: row.audio_url ? normalizeVocalAudioUrl(row.audio_url) : null,
        audio_original_url: row.audio_original_url ? normalizeVocalAudioUrl(row.audio_original_url) : null,
        createdAt: row.created_at || Date.now(),
        updatedAt: row.updated_at || Date.now(),
        createdBy: row.created_by || '',
        createdById: row.created_by_id || '',
        modifiedBy: row.modified_by || ''
    };
}

document.getElementById('import-input').addEventListener('change', async function(e) {
    if (blockIfOffline()) { e.target.value = ''; return; }
    const files = e.target.files;
    if (!files || !files.length) return;
    let total = 0;
    for (const file of Array.from(files)) {
        const ext = file.name.split('.').pop().toLowerCase(),
            content = await file.text();
        if (ext === 'json') {
            try {
                const d = JSON.parse(content);
                if (isSharedSongType(d.type)) {
                    const ids = sharedSongIds(d);
                    if (ids.length === 0) { showNotification('El JSON no contiene un ID de canción.', 'error'); continue; }
                    const rows = await fetchCanonicalSongsByIds(ids);
                    rows.forEach(row => {
                        const existing = songs.find(x => x.id === row.id);
                        if (existing) {
                            if (mergeSongAudioFields(existing, row.audio_url, row.audio_original_url)) total++;
                        } else {
                            songs.unshift(canonicalSongToLocal(row));
                            total++;
                        }
                    });
                    if (rows.length < ids.length) showNotification('Una o más canciones ya no existen en songs.', 'error');
                } else if (isSharedListType(d.type)) {
                    importListData(d);
                } else {
                    showNotification('JSON no reconocido.', 'error');
                }
            } catch (err) {
                showNotification('No se pudo consultar la canción compartida: ' + err.message, 'error');
            }
        } else if (ext === 'txt') {
            const parsed = parseSongFilename(file.name);
            const dk = parsed.key ? (NOTE_MAP[parsed.key] !== undefined ? dn(parsed.key) : parsed.key) : (detectKey(content));
            songs.unshift({ id: genId(), title: parsed.title, artist: parsed.artist, lyrics: content.trim(), originalKey: dk, currentKey: dk, tempo: parsed.bpm || 0, compas: '', tags: [], createdAt: Date.now(), updatedAt: Date.now(), createdBy: currentUser ? (currentUser.nombre ? currentUser.nombre + ' ' + (currentUser.apellido || '') : currentUser.id) : '', createdById: currentUser ? currentUser.id : '', needsCloudSync: true });
            total++;
        }
    }
    save('cb_songs', songs);
    e.target.value = '';
    showNotif('import-notification', total + ' canciones importadas', 'success');
    renderLibrary();
    if (currentUser && supabaseReady && total > 0) { syncSongsToCloud() }
});

// ============= IMPORT LIST (MEJORADO) =============
document.getElementById('import-list-input').addEventListener('change', async function(e) {
    if (blockIfOffline()) { e.target.value = ''; return; }
    const files = e.target.files;
    if (!files || !files.length) return;

    let imported = 0;
    for (const file of Array.from(files)) {
        const ext = file.name.split('.').pop().toLowerCase();
        if (ext !== 'json') continue;
        try {
            const content = await file.text();
            const d = JSON.parse(content);
            let ids = [];
            let listName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ').trim() || 'Lista importada';
            let listDescription = '';

            if (isSharedListType(d.type)) {
                ids = sharedListSongIds(d);
                listName = d.list?.name || listName;
                listDescription = d.list?.description || '';
            } else if (isSharedSongType(d.type)) {
                ids = sharedSongIds(d);
                listDescription = 'Importada desde canción';
            }

            if (ids.length === 0) {
                showNotification('El JSON no contiene IDs de canciones registrados.', 'error');
                continue;
            }

            const fileSongs = ids.map(id => ({ id }));
            const pendingOnly = ids.some(id => !songs.find(s => s.id === id));
            createOrMergeList({ name: listName, description: listDescription }, fileSongs, pendingOnly);
            imported++;
        } catch (err) {
            console.error('Error importando archivo:', err);
            showNotification('❌ Error al importar ' + file.name + ': ' + err.message, 'error');
        }
    }

    e.target.value = '';
    if (imported === 0) showNotification('No se encontraron archivos válidos para importar', 'error');
    else renderLists();
});

function importListData(d) {
    if (blockIfOffline()) return;
    const ids = sharedListSongIds(d);
    if (ids.length === 0) {
        showNotification('La lista no contiene IDs de canciones registrados.', 'error');
        return;
    }
    const fileSongs = ids.map(id => ({ id }));
    const pendingOnly = ids.some(id => !songs.find(s => s.id === id));
    createOrMergeList({
        name: d.list?.name || 'Lista importada',
        description: d.list?.description || ''
    }, fileSongs, pendingOnly);
}

// ============= REPERTORIO FUNCTIONS =============
const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const DAY_NAMES_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function fmtDate(ds) { const d = new Date(ds + 'T12:00:00'); return DAY_NAMES_SHORT[d.getDay()] + ' ' + d.getDate() + '/' + MONTH_NAMES[d.getMonth()].slice(0, 3) }
function fmtShortDate(ds) { const d = new Date(ds + 'T12:00:00'); return d.getDate() + ' ' + MONTH_NAMES[d.getMonth()].slice(0, 3) }

// Quita lo que esté entre paréntesis en un nombre (ej: "Kevin (2da voz)" -> "Kevin"),
// para que el resumen de "quiénes cantan" no arrastre anotaciones sueltas.
function cleanSingerName(name) {
    if (!name) return '';
    let n = String(name).replace(/\([^)]*\)/g, '');
    const slashIdx = n.indexOf('/');
    if (slashIdx !== -1) n = n.slice(0, slashIdx);
    return n.trim();
}

// ============= MODAL: Crear repertorio (Normal o Especial) =============
function openCreateRepertorioModal() {
    if (!canManageReps() || !supabaseReady) return;
    document.getElementById('crep-tipo').value = 'normal';
    document.getElementById('crep-fecha').value = '';
    document.getElementById('crep-grupo').value = 'domingo';
    document.getElementById('crep-nombre').value = '';
    document.getElementById('crep-error').classList.remove('show');
    onCrepTipoChange();
    document.getElementById('create-rep-modal').classList.add('active');
}

function closeCreateRepertorioModal() {
    document.getElementById('create-rep-modal').classList.remove('active');
}

function onCrepTipoChange() {
    const tipo = document.getElementById('crep-tipo').value;
    const esEspecial = tipo === 'especial';
    document.getElementById('crep-grupo-group').classList.toggle('hidden', !esEspecial);
    document.getElementById('crep-fecha-label').textContent = esEspecial ? 'Fecha del evento' : 'Fecha del domingo';
}

function showCrepError(msg) {
    const el = document.getElementById('crep-error');
    el.textContent = msg;
    el.classList.add('show');
}

async function submitCreateRepertorio() {
    if (!canManageReps() || !supabaseReady) return;
    const tipo = document.getElementById('crep-tipo').value;
    const fecha = document.getElementById('crep-fecha').value;
    const titulo = document.getElementById('crep-nombre').value.trim();
    const grupo = document.getElementById('crep-grupo').value;

    if (!fecha) { showCrepError('Falta la fecha'); return }
    if (!titulo) { showCrepError('Falta el nombre del repertorio'); return }

    const d = new Date(fecha + 'T12:00:00');
    let dom, lun, grupoUsado;
    if (tipo === 'especial') {
        // Un solo día real: se guarda la misma fecha en ambas columnas (fecha_lunes
        // no se usa ni se muestra para un repertorio Especial), y se recuerda qué
        // grupo de voces (Domingo o Lunes) es el que está a cargo.
        dom = d.toISOString().split('T')[0];
        lun = dom;
        grupoUsado = grupo;
    } else {
        dom = d.toISOString().split('T')[0];
        lun = new Date(d.getTime() + 86400000).toISOString().split('T')[0];
        grupoUsado = null;
    }

    const id = 'r' + Date.now().toString(36);
    try {
        const { error } = await supabaseClient.from('repertorios').insert({
            id, titulo, fecha_domingo: dom, fecha_lunes: lun,
            mes: d.getMonth() + 1, año: d.getFullYear(), estado: 'activo', created_at: Date.now(),
            tipo, grupo_usado: grupoUsado
        });
        if (error) throw error;
        closeCreateRepertorioModal();
        await loadRepertorios();
        renderRepertorios();
        showNotification('Repertorio creado', 'success');
        logActivity('rep_created', {
            repertorio: titulo,
            day: dom,
            tipo
        }, 'repertorio', id);
    } catch (e) { showCrepError('Error: ' + e.message) }
}

// Duplica un repertorio existente: mismo listado de canciones (con audio), sin vocalistas ni coros
async function showDuplicateRepertorioModal(repId) {
    if (!canManageReps() || !supabaseReady) return;
    const original = repertorios.find(r => r.id === repId);
    if (!original) return;
    const titulo = prompt('Nombre del nuevo repertorio (ej: 24/25 Agosto):', original.titulo + ' (copia)');
    if (!titulo) return;
    const fecha = prompt('Fecha del domingo (YYYY-MM-DD):', original.fecha_domingo);
    if (!fecha) return;
    const d = new Date(fecha + 'T12:00:00');
    const dom = d.toISOString().split('T')[0];
    const lun = new Date(d.getTime() + 86400000).toISOString().split('T')[0];
    const newId = 'r' + Date.now().toString(36);
    try {
        const { error } = await supabaseClient.from('repertorios').insert({
            id: newId, titulo, fecha_domingo: dom, fecha_lunes: lun,
            mes: d.getMonth() + 1, año: d.getFullYear(), estado: 'activo', created_at: Date.now()
        });
        if (error) throw error;

        // Solo se copian los datos propios del nuevo vínculo. El contenido de
        // cada canción se resolverá desde songs mediante source_song_id.
        const cancionesRows = (original.canciones || []).map((c, i) => ({
            id: genId(),
            repertorio_id: newId,
            source_song_id: c.source_song_id,
            dia: c.dia || 'ambos',
            orden: i + 1,
            vocalista_domingo: '',
            vocalista_lunes: '',
            coros_domingo: [],
            coros_lunes: [],
            coros_domingo_b: [],
            coros_lunes_b: [],
            created_at: Date.now()
        }));

        console.log('[Songs master] Payload de duplicación (solo vínculo):', cancionesRows);
        if (cancionesRows.length > 0) {
            const { error: err2 } = await supabaseClient.from('canciones_repertorio').insert(cancionesRows);
            if (err2) throw err2;
        }

        await loadRepertorios();
        renderRepertorios();
        showNotification('Repertorio duplicado (' + cancionesRows.length + ' canción(es), sin voces ni coros)', 'success');
        logActivity('rep_created', {
            repertorio: titulo,
            day: dom,
            duplicatedFrom: original.titulo
        }, 'repertorio', newId);
    } catch (e) {
        alert('Error al duplicar: ' + e.message);
    }
}

async function addSongToRepertorio(repId, defaultDia) {
    if (!canManageReps() || !supabaseReady) return;
    if (songs.length === 0) { alert('No hay canciones en tu biblioteca'); return }
    addSongDefaultDia = defaultDia || 'ambos';
    addSongDirectMode = (addSongDefaultDia === 'ambos');
    const picker = document.getElementById('rep-song-picker');
    if (!picker) return;
    picker.classList.remove('hidden');
    picker.innerHTML = '<div style="position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:200;display:flex;align-items:flex-end;justify-content:center" onclick="if(event.target===this)this.classList.add(\'hidden\')"><div style="background:#27272a;border-radius:16px 16px 0 0;width:100%;max-width:500px;max-height:calc(100vh - 20px);overflow-y:auto;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px))"><h3 style="font-size:1rem;font-weight:700;color:#fff;margin-bottom:12px">Seleccionar canción</h3><input type="text" id="rep-picker-search" class="input" placeholder="Buscar canción..." style="margin-bottom:10px" oninput="filterRepPicker()"><div id="rep-song-picker-list"></div></div></div>';
    const list = document.getElementById('rep-song-picker-list');
    list.innerHTML = songs.map(s => '<div class="card" style="margin-bottom:8px;padding:10px" onclick="confirmAddSongToRep(\'' + repId + '\',\'' + s.id + '\')"><div style="font-weight:600;color:#fff;font-size:.85rem">' + esc(s.title) + '</div><div style="font-size:.75rem;color:#a1a1aa">' + esc(s.artist) + '</div>' + (s.audio_url ? '<span style="font-size:.65rem;color:#4ade80">🎵 Audio vinculado</span>' : '') + '</div>').join('');
}

function filterRepPicker() {
    const q = (document.getElementById('rep-picker-search').value || '').toLowerCase();
    const list = document.getElementById('rep-song-picker-list');
    if (!list) return;
    const filtered = q ? songs.filter(s => s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)) : songs;
    list.innerHTML = filtered.map(s => '<div class="card" style="margin-bottom:8px;padding:10px" onclick="confirmAddSongToRep(\'' + (viewingRepId || '') + '\',\'' + s.id + '\')"><div style="font-weight:600;color:#fff;font-size:.85rem">' + esc(s.title) + '</div><div style="font-size:.75rem;color:#a1a1aa">' + esc(s.artist) + '</div>' + (s.audio_url ? '<span style="font-size:.65rem;color:#4ade80">🎵 Audio vinculado</span>' : '') + '</div>').join('');
    if (filtered.length === 0) list.innerHTML = '<div style="text-align:center;padding:20px;color:#71717a;font-size:.8rem">No se encontraron canciones</div>';
}

async function confirmAddSongToRep(repId, songId) {
    if (!canManageReps() || !supabaseReady) return;
    const s = songs.find(x => x.id === songId);
    const r = repertorios.find(x => x.id === repId);
    if (!s || !r) return;
    document.getElementById('rep-song-picker').innerHTML = '';

    if (addSongDirectMode) {
        const orden = r.canciones.length + 1;
        const id = 'rs' + Date.now().toString(36);
        const sourceSongId = s.sourceId || s.id;
        try {
            const { error } = await supabaseClient.from('canciones_repertorio').insert({
                id,
                repertorio_id: repId,
                source_song_id: sourceSongId,
                dia: 'ambos',
                orden,
                vocalista_domingo: '',
                vocalista_lunes: '',
                coros_domingo: [],
                coros_lunes: [],
                coros_domingo_b: [],
                coros_lunes_b: [],
                created_at: Date.now()
            });
            if (error) throw error;
            await loadRepertorios();
            renderRepertorios();
            showNotification('"' + s.title + '" agregada a ambos días', 'success');
        } catch (e) { alert('Error al guardar: ' + e.message) }
        return;
    }

    const ctxDay = addSongDefaultDia !== 'ambos' ? addSongDefaultDia : (repDay || 'domingo');
    vocalEditorDay = addSongDefaultDia;
    showVocalEditor(repId, songId, 'add', s, ctxDay);
logActivity('rep_song_added', {
    repertorio: r.titulo,
    dia: addSongDefaultDia,
    songTitle: s.title
}, 'repertorio', repId);
}

async function deleteRepertorio(repId) {
    if (!canManageReps() || !supabaseReady) return;
    const r = repertorios.find(x => x.id === repId);
    if (!confirm('¿Eliminar este repertorio y todas sus canciones?')) return;
    try {
        await supabaseClient.from('canciones_repertorio').delete().eq('repertorio_id', repId);
        await supabaseClient.from('repertorios').delete().eq('id', repId);
        await loadRepertorios();
        renderRepertorios();
        logActivity('rep_deleted', {
            repertorio: r ? r.titulo : repId
        }, 'repertorio', repId);
    } catch (e) { alert('Error: ' + e.message) }
}

function switchRepTab(tab) {
    repTab = tab;
    document.getElementById('rep-tab-active').className = 'rep-tab ' + (tab === 'active' ? 'active' : '');
    document.getElementById('rep-tab-history').className = 'rep-tab ' + (tab === 'history' ? 'active' : '');
    renderRepertorios()
}

function renderRepertorios() {
    const active = repertorios.filter(r => r.estado === 'activo').sort((a, b) => a.fecha_domingo > b.fecha_domingo ? 1 : a.fecha_domingo < b.fecha_domingo ? -1 : 0);
    const archived = repertorios.filter(r => r.estado === 'archivado');
    document.getElementById('rep-count').textContent = active.length + ' activos';
    const c = document.getElementById('rep-list');
    if (repTab === 'active') {
        const fc = document.getElementById('rep-filters');
        if (repAdmin) { fc.style.display = 'block';
            fc.innerHTML = '<button class="btn btn-amber" style="width:100%;margin-bottom:8px" onclick="openCreateRepertorioModal()">+ Crear repertorio</button>' } else { fc.style.display = 'none' }
        if (active.length === 0) {
            c.innerHTML = '<div class="empty"><div class="empty-icon"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#52525b" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></div><h2>No hay repertorios activos</h2><p>' + (repAdmin ? 'Crea uno desde el botón de gestionar' : 'Espera a que el admin cree uno') + '</p></div>';
            return
        }
        c.innerHTML = active.map((r, idx) => {
            const esEspecial = r.tipo === 'especial';
            const sc = r.canciones.length;
            const songsDom = r.canciones.filter(sng => sng.dia !== 'lunes');
            const songsLun = r.canciones.filter(sng => sng.dia !== 'domingo');
            const domVoices = songsDom.filter(sng => sng.vocalista_domingo).length;
            const lunVoices = songsLun.filter(sng => sng.vocalista_lunes).length;
            const isNext = idx === 0;
            const vocesMeta = sc === 0 ? '' : (esEspecial
                ? '<span class="rep-meta-item"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> Voces: ' + (r.grupo_usado === 'lunes' ? lunVoices : domVoices) + '</span>'
                : '<span class="rep-meta-item"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> Domingo: ' + domVoices + ' · Lunes: ' + lunVoices + '</span>');
            const tituloHtml = esEspecial
                ? ('🎉 ' + esc(r.titulo) + ' — ' + fmtDate(r.fecha_domingo))
                : (fmtDate(r.fecha_domingo) + ' | ' + fmtDate(r.fecha_lunes));

            // Resumen rápido, SOLO en la tarjeta "Actual": quién dirige, cuántas canciones y
            // quiénes cantan cada día (nombres sin repetir, sin lo que esté entre paréntesis
            // y cortando en la primera "/"). El resto de tarjetas se queda igual que antes.
            let summaryHtml = '';
            if (isNext) {
                const namesForDay = (daySongs, day) => {
                    const names = new Set();
                    daySongs.forEach(sng => {
                        const lead = day === 'domingo' ? sng.vocalista_domingo : sng.vocalista_lunes;
                        const coros = day === 'domingo' ? (sng.coros_domingo || []) : (sng.coros_lunes || []);
                        [lead, ...(Array.isArray(coros) ? coros : [])].forEach(n => { const clean = cleanSingerName(n); if (clean) names.add(clean) });
                    });
                    return Array.from(names);
                };
                const dayBlock = (label, emoji, color, dayKey, daySongs, dirigeName, isLast) => {
                    const dirigeTxt = dirigeName ? esc(dirigeName) : 'sin asignar';
                    const names = namesForDay(daySongs, dayKey);
                    const vocesTxt = names.length ? (names.length + ' voces: ' + names.map(esc).join(', ')) : 'voces: sin asignar';
                    return '<div style="color:' + color + ';font-weight:600;margin-bottom:1px">' + emoji + ' ' + label + '</div>'
                        + '<div style="color:#d4d4d8;margin-bottom:' + (isLast ? '0' : '8px') + '">Dirige: ' + dirigeTxt + ' • ' + daySongs.length + ' canciones • ' + vocesTxt + '</div>';
                };
                if (esEspecial) {
                    const grupo = r.grupo_usado || 'domingo';
                    const daySongs = grupo === 'lunes' ? songsLun : songsDom;
                    const dirige = grupo === 'lunes' ? r.dirige_lunes : r.dirige_domingo;
                    summaryHtml = '<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(63,63,70,.4);font-size:.75rem;line-height:1.5">'
                        + dayBlock(r.titulo, '🎉', '#fbbf24', grupo, daySongs, dirige, true)
                        + '</div>';
                } else {
                    summaryHtml = '<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(63,63,70,.4);font-size:.75rem;line-height:1.5">'
                        + dayBlock('Domingo', '🌞', '#60a5fa', 'domingo', songsDom, r.dirige_domingo, false)
                        + dayBlock('Lunes', '🌙', '#c084fc', 'lunes', songsLun, r.dirige_lunes, true)
                        + '</div>';
                }
            }
            return '<div class="rep-card' + (isNext ? ' rep-card-next' : '') + '" onclick="viewRepertorio(\'' + r.id + '\')">' + (isNext ? '<span class="rep-card-badge">Actual</span>' : '') + '<div style="display:flex;justify-content:space-between;align-items:flex-start"><div style="flex:1"><div class="rep-card-title"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg> ' + tituloHtml + '</div>' + (isNext ? '' : ('<div class="rep-card-meta"><span class="rep-meta-item"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> ' + sc + ' canciones</span>' + vocesMeta + '</div>' + (sc === 0 ? '<p style="font-size:.7rem;color:#71717a;margin-top:6px;font-style:italic">Aún sin canciones asignadas</p>' : ''))) + summaryHtml + '</div>' + (canManageReps() ? '<div style="display:flex;gap:4px;flex-shrink:0"><button class="btn-icon" onclick="event.stopPropagation();addSongToRepertorio(\'' + r.id + '\')" title="Agregar canción" style="color:#f59e0b"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button><button class="btn-icon" onclick="event.stopPropagation();showDuplicateRepertorioModal(\'' + r.id + '\')" title="Duplicar repertorio" style="color:#60a5fa"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button><button class="btn-icon btn-icon-red" onclick="event.stopPropagation();deleteRepertorio(\'' + r.id + '\')" title="Eliminar" style="color:#f87171"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></div>' : '') + '</div></div>';
        }).join('');
    } else {
        const uniqueYears = [...new Set(archived.map(r => r.año))].sort((a, b) => b - a);
        let filtered = archived;
        if (repHistoryMonth) filtered = filtered.filter(r => r.mes == repHistoryMonth);
        if (repHistoryYear) filtered = filtered.filter(r => r.año == repHistoryYear);
        filtered.sort((a, b) => b.fecha_domingo > a.fecha_domingo ? 1 : b.fecha_domingo < a.fecha_domingo ? -1 : 0);
        const fc = document.getElementById('rep-filters');
        fc.style.display = 'flex';
        fc.innerHTML = '<select class="input" style="flex:1;padding:6px 8px;font-size:.75rem" onchange="repHistoryMonth=this.value;renderRepertorios()"><option value="">Todos los meses</option>' + MONTH_NAMES.map((n, i) => '<option value="' + (i + 1) + '"' + (repHistoryMonth == i + 1 ? ' selected' : '') + '>' + n + '</option>').join('') + '</select><select class="input" style="flex:1;padding:6px 8px;font-size:.75rem" onchange="repHistoryYear=this.value;renderRepertorios()"><option value="">Todos los años</option>' + uniqueYears.map(y => '<option value="' + y + '"' + (repHistoryYear == y ? ' selected' : '') + '>' + y + '</option>').join('') + '</select>' + (repHistoryMonth || repHistoryYear ? '<button class="btn btn-zinc btn-sm" onclick="repHistoryMonth=\'\';repHistoryYear=\'\';renderRepertorios()">Limpiar</button>' : '');
        if (filtered.length === 0) {
            c.innerHTML = '<div class="empty"><div class="empty-icon"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#52525b" stroke-width="2"><polyline points="21,8 21,21 3,21 3,8"/><rect x="1" y="3" width="22" height="5"/></svg></div><h2>No hay repertorios en el historial</h2></div>';
            return
        }
        c.innerHTML = filtered.map(r => {
            const sc = r.canciones.length;
            const tituloHtml = r.tipo === 'especial' ? ('🎉 ' + esc(r.titulo) + ' — ' + fmtDate(r.fecha_domingo)) : (fmtDate(r.fecha_domingo) + ' | ' + fmtDate(r.fecha_lunes));
            return '<div class="rep-card" onclick="viewRepertorio(\'' + r.id + '\')" style="opacity:.8"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div style="flex:1"><div class="rep-card-title" style="color:#a1a1aa"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#71717a" stroke-width="2"><polyline points="21,8 21,21 3,21 3,8"/><rect x="1" y="3" width="22" height="5"/></svg> ' + tituloHtml + '</div><span style="font-size:.7rem;color:#71717a">' + sc + ' canciones</span></div>' + (canManageReps() ? '<button class="btn-icon" onclick="event.stopPropagation();showDuplicateRepertorioModal(\'' + r.id + '\')" title="Duplicar repertorio" style="color:#60a5fa;flex-shrink:0"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>' : '') + '</div></div>';
        }).join('');
    }
}

function viewRepertorio(id) {
    viewingRepId = id;
    const r = repertorios.find(x => x.id === id);
    if (r && r.tipo === 'especial') {
        // Un repertorio Especial solo tiene un grupo de voces real; no hay
        // pestaña que elegir, así que no se guarda/lee preferencia de día.
        repDay = r.grupo_usado || 'domingo';
    } else {
        var savedDay = load('cb_rep_day_' + id, null);
        repDay = savedDay || 'domingo';
    }
    showPage('repertorio')
}

function switchRepDay(day) {
    if (repDay !== day && markModeSurface === 'repertorio') closeMarkMode();
    repDay = day;
    save('cb_rep_day_' + viewingRepId, day);
    renderRepertorioView()
}

// Pestañas de día: en un repertorio Normal son Domingo/Lunes (interactivas);
// en uno Especial es una sola "pastilla" con el nombre del evento, informativa.
function renderRepDayTabs(r) {
    const el = document.getElementById('rep-day-tabs');
    if (!el) return;
    if (r.tipo === 'especial') {
        el.innerHTML = '<button class="rep-tab active" style="cursor:default">🎉 ' + esc(r.titulo) + '</button>';
    } else {
        el.innerHTML = '<button class="rep-tab ' + (repDay === 'domingo' ? 'active' : '') + '" id="rep-day-dom" onclick="switchRepDay(\'domingo\')">🌞 Domingo</button>'
            + '<button class="rep-tab ' + (repDay === 'lunes' ? 'active' : '') + '" id="rep-day-lun" onclick="switchRepDay(\'lunes\')">🌙 Lunes</button>';
    }
}

function saveDirige(repId, day, name) {
    if (!canEditVocals() || !supabaseReady) return;
    var field = day === 'domingo' ? 'dirige_domingo' : 'dirige_lunes';
    var updateObj = {};
    updateObj[field] = name;
    supabaseClient.from('repertorios').update(updateObj).eq('id', repId).then(function(result) {
        if (result.error) { console.error('Save dirige error:', result.error); return }
        var r = repertorios.find(x => x.id === repId);
        if (r) r[field] = name;
        showNotification('Dirige actualizado', 'success');
    }).catch(function(e) { console.error('Save dirige error:', e) });
}

// Navegación entre repertorios (anterior/siguiente), sin salir de la vista de detalle
function getRepertoriosNavList() {
    return repertorios.slice().sort((a, b) => (a.fecha_domingo || '').localeCompare(b.fecha_domingo || ''));
}

function navigateRepertorio(direction) {
    const list = getRepertoriosNavList();
    const idx = list.findIndex(r => r.id === viewingRepId);
    if (idx === -1) return;
    const newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= list.length) return;
    viewRepertorio(list[newIdx].id);
}

function renderRepertorioView() {
    const r = repertorios.find(x => x.id === viewingRepId);
    if (!r) return;
    const navList = getRepertoriosNavList();
    const navIdx = navList.findIndex(x => x.id === viewingRepId);
    const hasPrev = navIdx > 0;
    const hasNext = navIdx >= 0 && navIdx < navList.length - 1;
    const navHtml = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">'
        + '<button class="btn-icon" ' + (hasPrev ? 'onclick="navigateRepertorio(-1)"' : 'disabled style="opacity:.3"') + ' title="Repertorio anterior" style="gap:3px;color:#a1a1aa"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15,18 9,12 15,6"/></svg><span style="font-size:.75rem">Anterior</span></button>'
        + '<button class="btn-icon" ' + (hasNext ? 'onclick="navigateRepertorio(1)"' : 'disabled style="opacity:.3"') + ' title="Repertorio siguiente" style="gap:3px;color:#a1a1aa"><span style="font-size:.75rem">Siguiente</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9,18 15,12 9,6"/></svg></button>'
        + '</div>';
    const headerDateHtml = r.tipo === 'especial'
        ? '<h1 style="font-size:1.1rem;font-weight:700;color:#fff;margin-bottom:4px">' + fmtDate(r.fecha_domingo) + '</h1>'
        : ('<h1 style="font-size:1.1rem;font-weight:700;color:#fff;margin-bottom:4px">' + fmtDate(repDay === 'domingo' ? r.fecha_domingo : r.fecha_lunes) + '</h1><p style="font-size:.8rem;color:#71717a">' + fmtDate(repDay === 'domingo' ? r.fecha_lunes : r.fecha_domingo) + '</p>');
    document.getElementById('rep-view-header').innerHTML = navHtml + headerDateHtml;
    renderRepDayTabs(r);
    const songsForDay = r.canciones.filter(s => s.dia === 'ambos' || s.dia === repDay).sort((a, b) => a.orden - b.orden);
    const c = document.getElementById('rep-view-songs');

    var canEditDir = canEditVocals();
    var dirigeName = repDay === 'domingo' ? (r.dirige_domingo || '') : (r.dirige_lunes || '');
    var dirigeField = canEditDir ? '<input class="input" style="max-width:250px;padding:5px 8px;font-size:.85rem" value="' + esc(dirigeName) + '" placeholder="Nombre del dirige" onchange="saveDirige(\'' + r.id + '\',\'' + repDay + '\',this.value)"/>' : '<span style="font-size:.9rem;color:#fbbf24;font-weight:600">' + (dirigeName ? esc(dirigeName) : '<span style="color:#52525b;font-weight:400;font-style:italic">Sin asignar</span>') + '</span>';
    var dirigeHtml = '<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;background:rgba(39,39,42,.4);border:1px solid rgba(63,63,70,.4);border-radius:10px;margin-bottom:12px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg><span style="font-size:.8rem;color:#a1a1aa">Dirige:</span>' + dirigeField + '</div>';

    if (songsForDay.length === 0) {
        c.innerHTML = dirigeHtml + '<div class="empty"><div class="empty-icon"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#52525b" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></div><h2>No hay canciones para este día</h2><p>' + (canManageReps() ? 'Agrega canciones con el botón de abajo' : 'El admin aún no ha asignado canciones') + '</p>' + (canManageReps() ? '<button class="btn btn-amber" style="margin-top:10px" onclick="addSongToRepertorio(\'' + r.id + '\',\'' + repDay + '\')">+ Agregar canción</button>' : '') + '</div>';
        return
    }

    c.innerHTML = dirigeHtml + songsForDay.map(s => {
        var corosForDay = (repDay === 'domingo' ? (s.coros_domingo || []) : (s.coros_lunes || []));
        if (typeof corosForDay === 'string') corosForDay = corosForDay ? corosForDay.split(',').map(function(x) { return x.trim() }).filter(Boolean) : [];
        if (!Array.isArray(corosForDay)) corosForDay = [];
        const corosDisplay = corosForDay.length > 0 ? corosForDay.map(function(c, i) {
            return '<span style="display:inline-flex;align-items:center;gap:3px;margin-right:6px"><span style="width:14px;height:14px;background:rgba(245,158,11,.2);color:#fbbf24;border-radius:3px;display:inline-flex;align-items:center;justify-content:center;font-size:.55rem;font-weight:700">' + (i + 1) + '</span><span style="color:#a1a1aa;font-size:.7rem">' + esc(c) + '</span></span>'
        }).join('') : '';

        return '<div class="rep-song-card" data-song-id="' + s.id + '" onclick="viewRepSong(\'' + r.id + '\',\'' + s.id + '\')">' + (canManageReps() ? '<div class="rep-drag-handle" onclick="event.stopPropagation()" style="cursor:grab;color:#52525b;display:flex;align-items:center;justify-content:center;padding:0 6px;touch-action:none;align-self:stretch;flex-shrink:0"><svg width="14" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="8" cy="6" r="1.6"/><circle cx="16" cy="6" r="1.6"/><circle cx="8" cy="12" r="1.6"/><circle cx="16" cy="12" r="1.6"/><circle cx="8" cy="18" r="1.6"/><circle cx="16" cy="18" r="1.6"/></svg></div>' : '') + '<div class="rep-song-order">' + s.orden + '</div><div class="rep-song-info"><div class="rep-song-title">' + esc(s.titulo) + '</div><div class="rep-song-artist">' + esc(s.artista) + '</div><div class="rep-song-vocals"><span class="rep-vocal-main"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> Principal: ' + esc((repDay === 'domingo' ? (s.vocalista_domingo || 'Sin asignar') : (s.vocalista_lunes || 'Sin asignar'))) + '</span>' + (corosForDay.length > 0 ? '<span class="rep-vocal-chorus" style="display:inline-flex;flex-wrap:wrap;align-items:center">' + corosDisplay + '</span>' : '') + '</div><div class="rep-song-meta"><span class="rep-meta-item"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/></svg> ' + dn(s.tono_original) + '</span>' + (s.compas ? '<span class="rep-meta-item">' + s.compas + '</span>' : '') + (s.tempo ? '<span class="rep-meta-item">' + s.tempo + ' BPM</span>' : '') + '</div>' + (s.dia !== 'ambos' ? '<span class="rep-day-badge ' + (s.dia === 'domingo' ? 'dom' : 'lun') + '">Solo ' + (s.dia === 'domingo' ? 'Domingo' : 'Lunes') + '</span>' : '') + '</div>' + (canEditVocals() ? '<button class="btn-icon" onclick="event.stopPropagation();editRepVocals(\'' + r.id + '\',\'' + s.id + '\')" title="Editar vocales" style="color:#f59e0b;flex-shrink:0;align-self:center"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>' : '') + (canManageReps() ? '<button class="btn-icon btn-icon-red" onclick="event.stopPropagation();deleteRepSong(\'' + r.id + '\',\'' + s.id + '\')" title="Eliminar canción" style="flex-shrink:0;align-self:center"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' : '') + '</div>';
    }).join('') + (canManageReps() ? '<div style="text-align:center;padding:16px 0"><button class="btn btn-amber" onclick="addSongToRepertorio(\'' + r.id + '\',\'' + repDay + '\')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Agregar canción</button></div>' : '');
    initRepDragHandles();
}

// ============= DRAG & DROP para reordenar canciones del repertorio =============
let _repDrag = null;

function initRepDragHandles() {
    if (!canManageReps()) return;
    const container = document.getElementById('rep-view-songs');
    if (!container) return;
    container.querySelectorAll('.rep-song-card').forEach(card => {
        const handle = card.querySelector('.rep-drag-handle');
        if (!handle) return;
        handle.onpointerdown = (e) => startRepDrag(e, card, container);
    });
}

function startRepDrag(e, card, container) {
    e.preventDefault();
    const cards = [...container.querySelectorAll('.rep-song-card')];
    _repDrag = { card, container, cards, startY: e.clientY };
    card.style.position = 'relative';
    card.style.zIndex = '10';
    card.style.boxShadow = '0 8px 20px rgba(0,0,0,.4)';
    card.style.transition = 'none';
    document.addEventListener('pointermove', onRepDragMove);
    document.addEventListener('pointerup', onRepDragEnd, { once: true });
}

function onRepDragMove(e) {
    if (!_repDrag) return;
    const { card, container } = _repDrag;
    const dy = e.clientY - _repDrag.startY;
    card.style.transform = 'translateY(' + dy + 'px)';
    const cardMidY = card.getBoundingClientRect().top + card.offsetHeight / 2;
    const cards = [...container.querySelectorAll('.rep-song-card')];
    const idx = cards.indexOf(card);
    for (let i = 0; i < cards.length; i++) {
        const other = cards[i];
        if (other === card) continue;
        const rect = other.getBoundingClientRect();
        if (cardMidY > rect.top && cardMidY < rect.bottom) {
            if (i < idx) container.insertBefore(card, other);
            else container.insertBefore(card, other.nextSibling);
            _repDrag.startY = e.clientY;
            card.style.transform = 'translateY(0px)';
            break;
        }
    }
}

async function onRepDragEnd() {
    if (!_repDrag) return;
    const { card, container } = _repDrag;
    document.removeEventListener('pointermove', onRepDragMove);
    card.style.transform = '';
    card.style.position = '';
    card.style.zIndex = '';
    card.style.boxShadow = '';
    const finalCards = [...container.querySelectorAll('.rep-song-card')];
    const idx = finalCards.indexOf(card);
    const afterNeighborId = finalCards[idx + 1] ? finalCards[idx + 1].dataset.songId : null;
    const draggedId = card.dataset.songId;
    _repDrag = null;
    await commitRepDragOrder(draggedId, afterNeighborId);
}

// Reordena por ID dentro de la lista GLOBAL del repertorio (mismo criterio que
// ya usaba moveRepSong): se saca la canción arrastrada y se reinserta justo
// antes de su nuevo "vecino de abajo" visible en el día actual, preservando el
// orden relativo del resto (incluidas canciones "ambos" que aparecen en los dos días).
async function commitRepDragOrder(draggedId, afterNeighborId) {
    if (!canManageReps() || !supabaseReady) { renderRepertorioView(); return }
    const r = repertorios.find(x => x.id === viewingRepId);
    if (!r) return;
    const globalSorted = r.canciones.slice().sort((a, b) => (a.orden || 0) - (b.orden || 0));
    const idx = globalSorted.findIndex(x => x.id === draggedId);
    if (idx < 0) return;
    const [dragged] = globalSorted.splice(idx, 1);
    let insertAt = globalSorted.length;
    if (afterNeighborId) {
        const ni = globalSorted.findIndex(x => x.id === afterNeighborId);
        if (ni >= 0) insertAt = ni;
    }
    globalSorted.splice(insertAt, 0, dragged);
    try {
        for (let i = 0; i < globalSorted.length; i++) {
            const newOrden = i + 1;
            if (globalSorted[i].orden !== newOrden) {
                globalSorted[i].orden = newOrden;
                await supabaseClient.from('canciones_repertorio').update({ orden: newOrden }).eq('id', globalSorted[i].id);
            }
        }
        await loadRepertorios();
        renderRepertorioView();
    } catch (e) { alert('Error al reordenar: ' + e.message); renderRepertorioView() }
}

function viewRepSong(rid, sid) {
    stopAllAudio();
    closeMarkMode();
    viewingRepId = rid;
    viewingRepSongId = sid;
    repShowChords = true;
    const r = repertorios.find(x => x.id === rid);
    if (r) {
        const songsForDay = r.canciones.filter(s => s.dia === 'ambos' || s.dia === repDay).sort((a, b) => a.orden - b.orden);
        const idx = songsForDay.findIndex(x => x.id === sid);
        if (idx >= 0) repSongNavIndex = idx;
    }
    showPage('rep-song')
}

function goBackFromRepSong() { stopAllAudio();
    showPage('repertorio') }

// ---- "Memoria" de mostrar/ocultar: preferencia por usuario (localStorage),
// aplica a todas las canciones — igual que ya se recuerda Domingo/Lunes.
function loadCollapsePref(key, defaultVal) {
    const v = localStorage.getItem(key);
    if (v === null) return defaultVal;
    return v === '1';
}
function toggleRepAudioCollapse() {
    const collapsed = !loadCollapsePref('cb_rep_audio_collapsed', true);
    localStorage.setItem('cb_rep_audio_collapsed', collapsed ? '1' : '0');
    renderRepSongView();
}
function toggleLibraryAudioCollapse() {
    const collapsed = !loadCollapsePref('cb_lib_audio_collapsed', true);
    localStorage.setItem('cb_lib_audio_collapsed', collapsed ? '1' : '0');
    stopAllAudio();
    renderView();
}
function toggleRepVocesCollapse() {
    const collapsed = !loadCollapsePref('cb_rep_voces_collapsed', true);
    localStorage.setItem('cb_rep_voces_collapsed', collapsed ? '1' : '0');
    renderRepSongView();
}
function collapseChevronSvg(collapsed) {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#71717a" stroke-width="2" style="transition:transform .15s;transform:rotate(' + (collapsed ? '0' : '180') + 'deg)"><polyline points="6,9 12,15 18,9"/></svg>';
}
function collapseHintHtml(collapsed) {
    return '<span style="font-size:.62rem;color:#71717a;font-weight:400;margin-left:auto;margin-right:6px;white-space:nowrap">Toca para ' + (collapsed ? 'expandir' : 'minimizar') + '</span>';
}

function setRepSongView(showChords) {
    repShowChords = showChords;
    if (showChords && markModeActive && markModeSurface === 'repertorio') closeMarkMode();
    document.getElementById('toggle-lyrics').className = showChords ? 'inactive' : 'active';
    document.getElementById('toggle-chords').className = showChords ? 'active' : 'inactive';
    document.getElementById('rep-song-key').style.display = showChords ? '' : 'none';
    // Cuadro de "Audios de voces": exclusivo de Solo Letra. En Letra + Acordes se
    // oculta y se muestra en su lugar una notita indicando dónde encontrarlo.
    const voSection = document.getElementById('rep-song-vocal-section');
    const voNote = document.getElementById('rep-song-vocal-note');
    if (voSection) voSection.style.display = showChords ? 'none' : '';
    if (voNote) voNote.style.display = showChords ? '' : 'none';
    renderRepSongLyrics()
}

// Botones anterior/siguiente con el nombre de la canción (se corta con "…" si es largo).
function setRepNavButton(btnId, dir, song) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const arrow = dir === 'prev'
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15,18 9,12 15,6"/></svg>'
        : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9,18 15,12 9,6"/></svg>';
    if (song && song.titulo) {
        const label = '<span class="nav-arrows-label">' + esc(song.titulo) + '</span>';
        btn.innerHTML = dir === 'prev' ? arrow + label : label + arrow;
        btn.classList.add('has-label');
        btn.title = song.titulo;
    } else {
        btn.innerHTML = arrow;
        btn.classList.remove('has-label');
        btn.removeAttribute('title');
    }
}

function renderRepSongView() {
    const r = repertorios.find(x => x.id === viewingRepId);
    if (!r) return;
    const s = r.canciones.find(x => x.id === viewingRepSongId);
    if (!s) return;

    const nav = document.getElementById('rep-song-nav');
    const songsForDay = r.canciones.filter(x => x.dia === 'ambos' || x.dia === repDay).sort((a, b) => a.orden - b.orden);
    if (songsForDay.length > 1) {
        nav.classList.remove('hidden');
        const curIdx = songsForDay.findIndex(x => x.id === viewingRepSongId);
        if (curIdx >= 0) repSongNavIndex = curIdx;
        document.getElementById('rep-song-nav-info').textContent = (repSongNavIndex + 1) + ' / ' + songsForDay.length;
        document.getElementById('rep-song-prev-btn').disabled = repSongNavIndex <= 0;
        document.getElementById('rep-song-next-btn').disabled = repSongNavIndex >= songsForDay.length - 1;
        setRepNavButton('rep-song-prev-btn', 'prev', songsForDay[repSongNavIndex - 1]);
        setRepNavButton('rep-song-next-btn', 'next', songsForDay[repSongNavIndex + 1]);
    } else { nav.classList.add('hidden') }
    updateStickyOffsets();

    repCurrentKey = s.tono_original;
    var corosForDay = (repDay === 'domingo' ? (s.coros_domingo || []) : (s.coros_lunes || []));
    if (typeof corosForDay === 'string') corosForDay = corosForDay ? corosForDay.split(',').map(function(x) { return x.trim() }).filter(Boolean) : [];
    if (!Array.isArray(corosForDay)) corosForDay = [];

    const saveBtn = document.getElementById('save-rep-btn');
    if (saveBtn) {
        const already = songs.find(x => (x.sourceId || x.id) === s.source_song_id);
        if (already) {
            saveBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20,6 9,17 4,12"/></svg> Guardada';
            saveBtn.style.background = 'rgba(34,197,94,.2)';
            saveBtn.style.color = '#4ade80';
            saveBtn.style.borderColor = 'rgba(34,197,94,.3)';
            saveBtn.disabled = true;
        } else {
            saveBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg> ' + (isOnline ? 'Guardar' : 'Requiere conexión');
            saveBtn.style.background = 'rgba(39,39,46,.8)';
            saveBtn.style.color = '#a1a1aa';
            saveBtn.style.borderColor = 'rgba(63,63,70,.5)';
            saveBtn.disabled = !isOnline;
        }
    }

    const ntBtn = document.getElementById('notation-toggle');
    if (ntBtn) ntBtn.innerHTML = useFlats ? '♭' : '#';

    const dayName = fmtDate(repDay === 'domingo' ? r.fecha_domingo : r.fecha_lunes);
    const dayColor = repDay === 'domingo' ? '#60a5fa' : '#c084fc';
    const dayEmoji = repDay === 'domingo' ? '🌞' : '🌙';

    document.getElementById('rep-song-info').innerHTML = '<div style="text-align:center;margin-bottom:8px"><span style="font-size:.85rem;font-weight:700;color:' + dayColor + ';display:inline-flex;align-items:center;gap:4px;padding:4px 14px;background:' + (repDay === 'domingo' ? 'rgba(59,130,246,.15)' : 'rgba(168,85,247,.15)') + ';border:1px solid ' + (repDay === 'domingo' ? 'rgba(59,130,246,.3)' : 'rgba(168,85,247,.3)') + ';border-radius:8px">' + dayEmoji + ' ' + dayName + '</span></div><h1 style="font-size:1.1rem;font-weight:700;color:#fff;margin-bottom:2px">' + esc(s.titulo) + '</h1><p style="font-size:.8rem;color:#a1a1aa;margin-bottom:6px">' + esc(s.artista) + '</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><span style="font-size:.75rem;color:#fbbf24;display:flex;align-items:center;gap:4px"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> Principal: ' + esc(repDay === 'domingo' ? (s.vocalista_domingo || 'Sin asignar') : (s.vocalista_lunes || 'Sin asignar')) + '</span>' + (corosForDay.length > 0 ? '<span style="font-size:.7rem;color:#a1a1aa;display:inline-flex;flex-wrap:wrap;align-items:center;gap:2px">' + corosForDay.map(function(c, i) { return '<span style="display:inline-flex;align-items:center;gap:2px"><span style="width:14px;height:14px;background:rgba(245,158,11,.2);color:#fbbf24;border-radius:3px;display:inline-flex;align-items:center;justify-content:center;font-size:.55rem;font-weight:700">' + (i + 1) + '</span><span>' + esc(c) + '</span></span>' }).join('') + '</span>' : '') + '</div><div style="display:flex;gap:8px;flex-wrap:wrap"><span class="rep-meta-item"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/></svg> ' + dn(s.tono_original) + '</span>' + (s.compas ? '<span class="rep-meta-item">' + s.compas + '</span>' : '') + (s.tempo ? '<span class="rep-meta-item">' + s.tempo + ' BPM</span>' : '') + '</div>';

    document.getElementById('rep-song-key').innerHTML = '<button class="key-btn" onclick="changeRepKey(-1)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15,18 9,12 15,6"/></svg></button><button id="notation-toggle" onclick="toggleNotation()" class="key-btn" style="font-size:.85rem;font-family:monospace;color:#fbbf24" title="Alternar entre \u266D y #">' + (useFlats ? '\u266D' : '#') + '</button><div class="key-display"><div class="key-note">' + dn(repCurrentKey) + '</div>' + (repCurrentKey !== s.tono_original ? '<button class="key-original" onclick="resetRepKey()"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1,4 1,10 7,10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg> Original: ' + dn(s.tono_original) + '</button>' : '') + '</div><button class="key-btn" onclick="changeRepKey(1)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9,18 15,12 9,6"/></svg></button>';

    // Build vocal audios section
    let vocalAudiosHtml = '';
    let vocesCountForDay = 0;
    if (r && r.vocalAudios) {
        const sourceSongId = s.source_song_id || viewingRepSongId;
        const songAudios = r.vocalAudios.filter(va => (va.source_song_id || va.cancion_repertorio_id) === sourceSongId);
        const corosDom = Array.isArray(s.coros_domingo) ? s.coros_domingo : [];
        const corosLun = Array.isArray(s.coros_lunes) ? s.coros_lunes : [];
        const domAudios = songAudios.filter(va => va.dia === 'domingo');
        const lunAudios = songAudios.filter(va => va.dia === 'lunes');
        const hasAnyAudio = domAudios.some(a => a.audio_url) || lunAudios.some(a => a.audio_url);

        if (hasAnyAudio || corosDom.length > 0 || corosLun.length > 0) {
            vocalAudiosHtml = '<div style="display:flex;flex-direction:column;gap:10px">';

            // Colores: Coros 1&3 = amber, Coros 2&4 = cyan
            const coroColors = [
                { bg: 'rgba(245,158,11,.08)', border: 'rgba(245,158,11,.25)', text: '#fbbf24', badge: 'rgba(245,158,11,.2)' },
                { bg: 'rgba(34,211,238,.06)', border: 'rgba(34,211,238,.2)', text: '#22d3ee', badge: 'rgba(34,211,238,.15)' },
                { bg: 'rgba(245,158,11,.08)', border: 'rgba(245,158,11,.25)', text: '#fbbf24', badge: 'rgba(245,158,11,.2)' },
                { bg: 'rgba(34,211,238,.06)', border: 'rgba(34,211,238,.2)', text: '#22d3ee', badge: 'rgba(34,211,238,.15)' }
            ];

            if (repDay === 'domingo') {
                vocalAudiosHtml += '<div style="background:rgba(27,27,30,.4);border:1px solid rgba(245,158,11,.2);border-radius:10px;padding:10px">';
                vocalAudiosHtml += '<div style="display:flex;align-items:center;gap:4px;margin-bottom:8px"><span style="font-size:.75rem;font-weight:600;color:#fbbf24">🌞 Domingo</span>';
                if (s.vocalista_domingo) vocalAudiosHtml += '<span style="font-size:.6rem;color:#71717a">· Principal: ' + esc(s.vocalista_domingo) + '</span>';
                vocalAudiosHtml += '</div>';
                vocalAudiosHtml += '<div style="display:flex;flex-direction:column;gap:4px">';
                for (let coro = 1; coro <= 4; coro++) {
                    const audioA = domAudios.find(va => va.coro_number === coro && (va.part || 'a') === 'a');
                    const audioB = domAudios.find(va => va.coro_number === coro && (va.part || 'a') === 'b');
                    const coroNameA = (Array.isArray(corosDom) && corosDom[coro - 1]) ? corosDom[coro - 1] : '';
                    const corosDomB = s.coros_domingo_b ? (typeof s.coros_domingo_b === 'string' ? JSON.parse(s.coros_domingo_b || '[]') : s.coros_domingo_b) : [];
                    const coroNameB = (Array.isArray(corosDomB) && corosDomB[coro - 1]) ? corosDomB[coro - 1] : '';
                    const cc = coroColors[coro - 1];
                    const hasA = !!(coroNameA || (audioA && audioA.audio_url));
                    const hasB = !!(coroNameB || (audioB && audioB.audio_url));
                    if (hasA) vocesCountForDay++;
                    if (hasB) vocesCountForDay++;
                    const audioKeyA = viewingRepId + '_' + viewingRepSongId + '_domingo_' + coro + '_a';
                    const audioKeyB = viewingRepId + '_' + viewingRepSongId + '_domingo_' + coro + '_b';
                    const cellA = '<div style="display:flex;align-items:center;gap:4px;padding:4px 5px;background:' + cc.bg + ';border-radius:5px;border:1px solid ' + cc.border + '">'
                        + '<span style="min-width:14px;font-size:.55rem;color:' + cc.text + ';font-weight:700;background:' + cc.badge + ';padding:1px 3px;border-radius:3px;text-align:center">' + coro + 'A</span>'
                        + (audioA && audioA.audio_url ? '<button class="btn-icon" data-vocal-key="' + audioKeyA + '" onclick="playVocalAudio(\'' + audioKeyA + '\',\'' + audioA.audio_url + '\')" style="color:#4ade80;padding:1px" title="Reproducir"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg></button>' : '')
                        + '<div style="flex:1;min-width:0;font-size:.6rem;color:' + (coroNameA ? '#d4d4d8' : '#52525b') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (coroNameA ? esc(coroNameA) : (audioA && audioA.audio_url ? 'Audio' : '—')) + '</div>'
                        + '</div>';
                    const cellB = '<div style="display:flex;align-items:center;gap:4px;padding:4px 5px;background:' + cc.bg + ';border-radius:5px;border:1px solid ' + cc.border + '">'
                        + '<span style="min-width:14px;font-size:.55rem;color:' + cc.text + ';font-weight:700;background:' + cc.badge + ';padding:1px 3px;border-radius:3px;text-align:center">' + coro + 'B</span>'
                        + (audioB && audioB.audio_url ? '<button class="btn-icon" data-vocal-key="' + audioKeyB + '" onclick="playVocalAudio(\'' + audioKeyB + '\',\'' + audioB.audio_url + '\')" style="color:#4ade80;padding:1px" title="Reproducir"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg></button>' : '')
                        + '<div style="flex:1;min-width:0;font-size:.6rem;color:' + (coroNameB ? '#d4d4d8' : '#52525b') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (coroNameB ? esc(coroNameB) : (audioB && audioB.audio_url ? 'Audio' : '—')) + '</div>'
                        + '</div>';
                    if (hasA === hasB) {
                        vocalAudiosHtml += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">' + cellA + cellB + '</div>';
                    } else if (hasA) {
                        vocalAudiosHtml += '<div style="display:grid;grid-template-columns:1fr;gap:4px">' + cellA + '</div>';
                    } else {
                        vocalAudiosHtml += '<div style="display:grid;grid-template-columns:1fr;gap:4px">' + cellB + '</div>';
                    }
                }
                vocalAudiosHtml += '</div></div>';
            }

            if (repDay === 'lunes') {
                vocalAudiosHtml += '<div style="background:rgba(27,27,30,.4);border:1px solid rgba(192,132,252,.2);border-radius:10px;padding:10px">';
                vocalAudiosHtml += '<div style="display:flex;align-items:center;gap:4px;margin-bottom:8px"><span style="font-size:.75rem;font-weight:600;color:#c084fc">🌙 Lunes</span>';
                if (s.vocalista_lunes) vocalAudiosHtml += '<span style="font-size:.6rem;color:#71717a">· Principal: ' + esc(s.vocalista_lunes) + '</span>';
                vocalAudiosHtml += '</div>';
                vocalAudiosHtml += '<div style="display:flex;flex-direction:column;gap:4px">';
                for (let coro = 1; coro <= 4; coro++) {
                    const audioA = lunAudios.find(va => va.coro_number === coro && (va.part || 'a') === 'a');
                    const audioB = lunAudios.find(va => va.coro_number === coro && (va.part || 'a') === 'b');
                    const coroNameA = (Array.isArray(corosLun) && corosLun[coro - 1]) ? corosLun[coro - 1] : '';
                    const corosLunB = s.coros_lunes_b ? (typeof s.coros_lunes_b === 'string' ? JSON.parse(s.coros_lunes_b || '[]') : s.coros_lunes_b) : [];
                    const coroNameB = (Array.isArray(corosLunB) && corosLunB[coro - 1]) ? corosLunB[coro - 1] : '';
                    const cc = coroColors[coro - 1];
                    const hasA = !!(coroNameA || (audioA && audioA.audio_url));
                    const hasB = !!(coroNameB || (audioB && audioB.audio_url));
                    if (hasA) vocesCountForDay++;
                    if (hasB) vocesCountForDay++;
                    const audioKeyA = viewingRepId + '_' + viewingRepSongId + '_lunes_' + coro + '_a';
                    const audioKeyB = viewingRepId + '_' + viewingRepSongId + '_lunes_' + coro + '_b';
                    const cellA = '<div style="display:flex;align-items:center;gap:4px;padding:4px 5px;background:' + cc.bg + ';border-radius:5px;border:1px solid ' + cc.border + '">'
                        + '<span style="min-width:14px;font-size:.55rem;color:' + cc.text + ';font-weight:700;background:' + cc.badge + ';padding:1px 3px;border-radius:3px;text-align:center">' + coro + 'A</span>'
                        + (audioA && audioA.audio_url ? '<button class="btn-icon" data-vocal-key="' + audioKeyA + '" onclick="playVocalAudio(\'' + audioKeyA + '\',\'' + audioA.audio_url + '\')" style="color:#4ade80;padding:1px" title="Reproducir"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg></button>' : '')
                        + '<div style="flex:1;min-width:0;font-size:.6rem;color:' + (coroNameA ? '#d4d4d8' : '#52525b') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (coroNameA ? esc(coroNameA) : (audioA && audioA.audio_url ? 'Audio' : '—')) + '</div>'
                        + '</div>';
                    const cellB = '<div style="display:flex;align-items:center;gap:4px;padding:4px 5px;background:' + cc.bg + ';border-radius:5px;border:1px solid ' + cc.border + '">'
                        + '<span style="min-width:14px;font-size:.55rem;color:' + cc.text + ';font-weight:700;background:' + cc.badge + ';padding:1px 3px;border-radius:3px;text-align:center">' + coro + 'B</span>'
                        + (audioB && audioB.audio_url ? '<button class="btn-icon" data-vocal-key="' + audioKeyB + '" onclick="playVocalAudio(\'' + audioKeyB + '\',\'' + audioB.audio_url + '\')" style="color:#4ade80;padding:1px" title="Reproducir"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg></button>' : '')
                        + '<div style="flex:1;min-width:0;font-size:.6rem;color:' + (coroNameB ? '#d4d4d8' : '#52525b') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (coroNameB ? esc(coroNameB) : (audioB && audioB.audio_url ? 'Audio' : '—')) + '</div>'
                        + '</div>';
                    if (hasA === hasB) {
                        vocalAudiosHtml += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">' + cellA + cellB + '</div>';
                    } else if (hasA) {
                        vocalAudiosHtml += '<div style="display:grid;grid-template-columns:1fr;gap:4px">' + cellA + '</div>';
                    } else {
                        vocalAudiosHtml += '<div style="display:grid;grid-template-columns:1fr;gap:4px">' + cellB + '</div>';
                    }
                }
                vocalAudiosHtml += '</div></div>';
            }

            vocalAudiosHtml += '</div>';
        }
    }

    // En app.js, en la función renderRepSongView(), reemplaza esta sección:
    const audioCollapsed = loadCollapsePref('cb_rep_audio_collapsed', true);
    // Las voces son el bloque que más suele necesitar orientación durante el
    // ensayo, por eso quedan abiertas por defecto; la preferencia del usuario
    // sigue teniendo prioridad si ya se guardó una elección.
    const vocesCollapsed = loadCollapsePref('cb_rep_voces_collapsed', false);

    const repSecuenciaHtml = '<div style="font-size:.7rem;color:#71717a;font-weight:600;margin-bottom:4px">🎵 Secuencia</div>' + (s.audio_url ? '<div class="audio-player" id="rep-audio-player"><button class="audio-play-btn" onclick="toggleRepAudio()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5"><polygon points="5,3 19,12 5,21"/></svg></button><div class="audio-progress"><div class="audio-bar" onclick="seekRepAudio(event)" ontouchstart="seekRepAudioTouch(event)" ontouchmove="seekRepAudioTouch(event)" style=touch-action:none"><div class="audio-bar-fill" id="rep-audio-fill" style="width:0%"></div></div><div class="audio-time"><span id="rep-audio-current">0:00</span><span id="rep-audio-duration">--:--</span></div></div></div>' : '<div style="background:rgba(39,39,42,.3);border:1px solid rgba(63,63,70,.3);border-radius:12px;padding:16px;text-align:center;margin-bottom:12px"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#52525b" stroke-width="2" style="margin:0 auto 8px"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg><p style="font-size:.8rem;color:#71717a">Audio no disponible</p></div>');
    // "Canción" (audio_original_url) es opcional: si no tiene, el bloque no aparece en absoluto (nadie ve un hueco vacío aquí).
    const repCancionHtml = s.audio_original_url ? ('<div style="font-size:.7rem;color:#71717a;font-weight:600;margin:10px 0 4px">🎤 Canción</div><div class="audio-player" id="rep-audio-original-player"><button class="audio-play-btn" id="rep-audio-original-play-btn" onclick="toggleRepAudioOriginal()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5"><polygon points="5,3 19,12 5,21"/></svg></button><div class="audio-progress"><div class="audio-bar" onclick="seekRepAudioOriginal(event)" ontouchstart="seekRepAudioOriginalTouch(event)" ontouchmove="seekRepAudioOriginalTouch(event)" style="touch-action:none"><div class="audio-bar-fill" id="rep-audio-original-fill" style="width:0%"></div></div><div class="audio-time"><span id="rep-audio-original-current">0:00</span><span id="rep-audio-original-duration">--:--</span></div></div></div>') : '';

    // Sección "Audio" colapsable (Secuencia + Canción juntas) — se recuerda
    // abierta/cerrada por usuario, igual para todas las canciones.
    const audioCount = (s.audio_url ? 1 : 0) + (s.audio_original_url ? 1 : 0);
    const audioSectionHtml = '<div style="background:rgba(27,27,30,.4);border:1px solid rgba(245,158,11,.2);border-radius:10px;padding:10px;margin-bottom:6px"><button onclick="toggleRepAudioCollapse()" style="width:100%;display:flex;align-items:center;justify-content:space-between;background:none;border:none;padding:2px 0;cursor:pointer"><span style="font-size:.8rem;font-weight:600;color:#d4d4d8;display:flex;align-items:center;gap:6px"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> Audio (' + audioCount + ')</span>' + collapseHintHtml(audioCollapsed) + collapseChevronSvg(!audioCollapsed) + '</button><div style="display:' + (audioCollapsed ? 'none' : '') + ';margin-top:8px">' + repSecuenciaHtml + repCancionHtml + '</div></div>';

    document.getElementById('rep-song-audio').innerHTML = audioSectionHtml + (vocalAudiosHtml ? ('<div id="rep-song-vocal-note" style="display:' + (repShowChords ? '' : 'none') + ';font-size:.7rem;color:#71717a;margin:12px 0;text-align:center">Audios de voces disponibles en Solo Letra</div>' + '<div id="rep-song-vocal-section" style="display:' + (repShowChords ? 'none' : '') + ';margin-top:6px;background:rgba(27,27,30,.4);border:1px solid rgba(245,158,11,.2);border-radius:10px;padding:10px"><button onclick="toggleRepVocesCollapse()" style="width:100%;display:flex;align-items:center;justify-content:space-between;background:none;border:none;padding:2px 0;cursor:pointer"><span style="display:flex;align-items:center;gap:6px"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg><span style="font-size:.85rem;font-weight:600;color:#fbbf24">Audios de voces (' + vocesCountForDay + ')</span></span>' + collapseHintHtml(vocesCollapsed) + collapseChevronSvg(!vocesCollapsed) + '</button><div style="display:' + (vocesCollapsed ? 'none' : '') + ';margin-top:8px">' + vocalAudiosHtml + '<div id="vocal-audio-player-bar" class="audio-player" style="display:none;margin-top:10px"><button class="audio-play-btn" onclick="toggleVocalAudioFromBar()" style="width:36px;height:36px"><svg width="16" height="16" viewBox="0 0 24 24" fill="#000" stroke="#000" stroke-width="2.5"><polygon points="5,3 19,12 5,21"/></svg></button><div class="audio-progress"><div class="audio-bar" onclick="seekVocalAudio(event)" ontouchstart="seekVocalAudioTouch(event)" ontouchmove="seekVocalAudioTouch(event)" style="touch-action:none"><div class="audio-bar-fill" id="vocal-audio-fill" style="width:0%"></div></div><div class="audio-time"><span id="vocal-audio-current">0:00</span><span id="vocal-audio-duration">--:--</span></div></div></div></div></div>') : '');
    document.getElementById('toggle-lyrics').className = repShowChords ? 'inactive' : 'active';
    document.getElementById('toggle-chords').className = repShowChords ? 'active' : 'inactive';
    document.getElementById('rep-song-key').style.display = repShowChords ? '' : 'none';

    const adminActions = document.getElementById('rep-song-admin-actions');
    if (adminActions) {
        if (canManageReps()) {
            adminActions.innerHTML = '<button class="btn btn-sm" style="background:rgba(248,113,113,.15);color:#f87171;border:1px solid rgba(248,113,113,.3);gap:4px;margin-left:4px" onclick="deleteRepSong(\'' + viewingRepId + '\',\'' + viewingRepSongId + '\')"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Eliminar</button>';
        } else {
            adminActions.innerHTML = '';
        }
    }
    renderRepSongLyrics();
}

function deleteRepSong(repId, songId) {
    if (!canManageReps() || !supabaseReady) return;
    const r = repertorios.find(x => x.id === repId);
    if (!r) return;
    const s = r.canciones.find(x => x.id === songId);
    if (!s) return;
    if (!confirm('¿Eliminar "' + s.titulo + '" de este repertorio?')) return;
    supabaseClient.from('canciones_repertorio').delete().eq('id', songId).then(async function(result) {
        if (result.error) { alert('Error: ' + result.error.message); return }
        await loadRepertorios();
        await renumberRepSongs(repId);
        await loadRepertorios();
        if (viewingRepId === repId && viewingRepSongId === songId) {
            showPage('repertorio');
        } else {
            renderRepertorioView();
        }
    }).catch(function(e) { alert('Error: ' + e.message) });
logActivity('rep_song_removed', {
    repertorio: r.titulo,
    songTitle: s.titulo
}, 'repertorio', repId);
}

function changeRepKey(d) {
    const r = repertorios.find(x => x.id === viewingRepId);
    const s = r?.canciones.find(x => x.id === viewingRepSongId);
    if (!s) return;
    const currentIdx = NOTE_MAP[repCurrentKey] ?? 0;
    const newIdx = (currentIdx + d + 12) % 12;
    repCurrentKey = useFlats ? FLATS[newIdx] : SHARPS[newIdx];
    document.getElementById('rep-song-key').innerHTML = '<button class="key-btn" onclick="changeRepKey(-1)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15,18 9,12 15,6"/></svg></button><button id="notation-toggle" onclick="toggleNotation()" class="key-btn" style="font-size:.85rem;font-family:monospace;color:#fbbf24" title="Alternar entre \u266D y #">' + (useFlats ? '\u266D' : '#') + '</button><div class="key-display"><div class="key-note">' + dn(repCurrentKey) + '</div>' + (repCurrentKey !== s.tono_original ? '<button class="key-original" onclick="resetRepKey()"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1,4 1,10 7,10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg> Original: ' + dn(s.tono_original) + '</button>' : '') + '</div><button class="key-btn" onclick="changeRepKey(1)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9,18 15,12 9,6"/></svg></button>';
    renderRepSongLyrics()
}

function resetRepKey() {
    const r = repertorios.find(x => x.id === viewingRepId);
    const s = r?.canciones.find(x => x.id === viewingRepSongId);
    if (!s) return;
    repCurrentKey = s.tono_original;
    changeRepKey(0)
}

async function renderRepSongLyrics() {
    const r = repertorios.find(x => x.id === viewingRepId);
    if (!r) return;
    const s = r.canciones.find(x => x.id === viewingRepSongId);
    if (!s) return;
    const semi = getS(s.tono_original, repCurrentKey);
    const c = document.getElementById('rep-song-lyrics');

    if (repShowChords) {
        c.innerHTML = s.letra_acordes.split('\n').map(line => {
            const t = semi !== 0 ? transposeLine(line, semi) : line;
            if (/\[[^\]]+\]/.test(t)) {
                let h = '<div class="lyrics-line">' + t.replace(/\[([^\]]+)\]/g, (m, p1) => '<span class="chord">' + displayChord(p1) + '</span>');
                h = h.replace(/\(([^)]+)\)/g, '<span class="lyrics-section">$1</span>');
                h = h.replace(/\s*\{\d+\}/g, '');
                return h + '</div>'
            }
            if (/\([^)]+\)/.test(line)) {
                var _dl = line.replace(/\s*\{\d+\}/g, '');
                return '<div class="lyrics-line">' + _dl.replace(/\(([^)]+)\)/g, '<span class="lyrics-section">$1</span>') + '</div>'
            }
            return '<div class="lyrics-line">' + (line || '&nbsp;') + '</div>'
        }).join('') + getSongNoteHtml(s)
    } else {
        var lyricsHtml = '';
        var srcId = s.source_song_id || viewingRepSongId;
        var sectionNotes = {};
        if (srcId) { sectionNotes = await loadSectionNotes(srcId, repDay) }
        s.letra_acordes.split('\n').forEach(function(line) {
            var t2 = semi !== 0 ? transposeLine(line, semi) : line;
            if (/\[[^\]]+\]/.test(t2)) {
                var stripped = t2.replace(/\s*\[[^\]]+\]\s*/g, ' ').trim();
                var h2 = '<div class="lyrics-line">';
                if (/\(([^)]+)\)/.test(t2)) {
                    var secMatch = t2.match(/\(([^)]+)\)/);
                    var secName = secMatch ? secMatch[1] : '';
                    var idMatch = t2.match(/\)\s*\{(\d+)\}/);
                    var secId = idMatch ? idMatch[1] : '';
                    var noteKey = secId ? secName + '_' + secId : secName;
                    var noteVal = (sectionNotes[noteKey] || '').replace(/"/g, '&quot;');
                    var displayLine = stripped.replace(/\s*\{\d+\}/g, '');
                    h2 += displayLine.replace(/\(([^)]+)\)/g, '<span class="lyrics-section">$1</span>');
                    if (srcId && canEditVocals()) {
                        h2 += '<span class="section-note-wrap"><input class="section-note-input" value="' + noteVal + '" placeholder="nota..." oninput="onSectionNoteInput(\'' + srcId + '\',\'' + repDay + '\',\'' + noteKey.replace(/'/g, "\\'") + '\',this)"><span class="section-note-status"></span></span>'
                    } else if (sectionNotes[noteKey]) { h2 += '<span class="section-note-display">' + esc(sectionNotes[noteKey]) + '</span>' }
                } else {
                    h2 += stripped.replace(/\s*\{\d+\}/g, '');
                }
                lyricsHtml += h2 + '</div>'
            } else if (/\(([^)]+)\)/.test(t2)) {
                var secMatch2 = t2.match(/\(([^)]+)\)/);
                var secName2 = secMatch2 ? secMatch2[1] : '';
                var idMatch2 = t2.match(/\)\s*\{(\d+)\}/);
                var secId2 = idMatch2 ? idMatch2[1] : '';
                var noteKey2 = secId2 ? secName2 + '_' + secId2 : secName2;
                var noteVal2 = (sectionNotes[noteKey2] || '').replace(/"/g, '&quot;');
                var displayLine2 = t2.replace(/\s*\{\d+\}/g, '');
                var h3 = '<div class="lyrics-line">' + displayLine2.replace(/\(([^)]+)\)/g, '<span class="lyrics-section">$1</span>');
                if (srcId && canEditVocals()) {
                    h3 += '<span class="section-note-wrap"><input class="section-note-input" value="' + noteVal2 + '" placeholder="nota..." oninput="onSectionNoteInput(\'' + srcId + '\',\'' + repDay + '\',\'' + noteKey2.replace(/'/g, "\\'") + '\',this)"><span class="section-note-status"></span></span>'
                } else if (sectionNotes[noteKey2]) { h3 += '<span class="section-note-display">' + esc(sectionNotes[noteKey2]) + '</span>' }
                lyricsHtml += h3 + '</div>'
            } else {
                lyricsHtml += '<div class="lyrics-line">' + (t2 || '&nbsp;') + '</div>'
            }
        });
        lyricsHtml += getSongNoteHtml(s);
        c.innerHTML = lyricsHtml;
        applyWordMarking('rep-song-lyrics', srcId, repDay);
    }
    buildSongSectionsBar('rep-song-lyrics', 'rep-song-sections', 'rep-song-sections-title');
    renderMarkModeUI();
}

function repSongNav(dir) {
    const r = repertorios.find(x => x.id === viewingRepId);
    if (!r) return;
    const songsForDay = r.canciones.filter(s => s.dia === 'ambos' || s.dia === repDay).sort((a, b) => a.orden - b.orden);
    const newIdx = repSongNavIndex + dir;
    if (newIdx >= 0 && newIdx < songsForDay.length) {
        closeMarkMode();
        stopAllAudio();
        repSongNavIndex = newIdx;
        viewingRepSongId = songsForDay[newIdx].id;
        repShowChords = true;
        window.scrollTo(0, 0);
        showPage('rep-song')
    }
}

function goBackFromView() {
    if (viewReturnTo === 'listview') { showPage('listview') } else { showPage('library') }
}

// ============= VOCAL EDITOR =============
function editRepVocals(repId, songId) {
    if (!canEditVocals()) { if (!isOnline) blockIfOffline(); return; }
    const r = repertorios.find(x => x.id === repId);
    if (!r) return;
    const s = r.canciones.find(x => x.id === songId);
    if (!s) return;
    showVocalEditor(repId, songId, 'edit', s, repDay);
}

function showVocalEditor(repId, songId, mode, songData, contextDay) {
    vocalEditorRepId = repId;
    vocalEditorSongId = songId;
    vocalEditorMode = mode;
    vocalEditorContextDay = contextDay || 'domingo';
    vocalEditorDay = songData ? (songData.dia || 'ambos') : 'ambos';

    const isDom = vocalEditorContextDay === 'domingo';
    const dayColor = isDom ? '#fbbf24' : '#c084fc';
    const dayLabel = isDom ? 'Domingo' : 'Lunes';
    const dayEmoji = isDom ? '🌞' : '🌙';

    document.getElementById('vocal-editor-title').textContent = mode === 'add' ? 'Asignar vocales' : 'Editar vocales';
    document.getElementById('vocal-editor-subtitle').textContent = 'Para ' + dayEmoji + ' ' + dayLabel;

    const badge = document.getElementById('vocal-editor-day-badge');
    badge.textContent = dayLabel;
    badge.style.background = isDom ? 'rgba(245,158,11,.2)' : 'rgba(192,132,252,.2)';
    badge.style.color = dayColor;

    document.getElementById('vocal-main-label').textContent = 'Vocalista principal ' + dayLabel;
    document.getElementById('vocal-main-label').style.color = dayColor;
    document.getElementById('vocal-coros-label').textContent = 'Coros ' + dayLabel;
    document.getElementById('vocal-coros-label').style.color = dayColor;

    const mainSvg = document.querySelector('#vocal-section-main svg');
    if (mainSvg) mainSvg.setAttribute('stroke', dayColor);
    const corosSvg = document.querySelector('#vocal-section-coros svg');
    if (corosSvg) corosSvg.setAttribute('stroke', dayColor);

    // Las vocales pertenecen al vínculo con el repertorio. Nunca se leen ni
    // se guardan como propiedades de la canción global en songs.
    let mainName = '';
    let corosRaw = [];
    if (isDom) {
        mainName = songData ? (songData.vocalista_domingo || '') : '';
        corosRaw = songData ? (songData.coros_domingo || []) : [];
    } else {
        mainName = songData ? (songData.vocalista_lunes || '') : '';
        corosRaw = songData ? (songData.coros_lunes || []) : [];
    }
    if (typeof corosRaw === 'string') corosRaw = corosRaw ? corosRaw.split(',').map(function(x) { return x.trim() }).filter(Boolean) : [];
    if (!Array.isArray(corosRaw)) corosRaw = [];

    document.getElementById('vocal-input-main').value = mainName;
    for (let i = 1; i <= 4; i++) {
        const el = document.getElementById('vocal-coro-' + i);
        if (el) el.value = corosRaw[i - 1] || '';
    }
    // Load part B names from the repertorio relationship row.
    let corosRawB = [];
    if (isDom) {
        const rawB = songData ? (songData.coros_domingo_b || []) : [];
        corosRawB = typeof rawB === 'string' ? (rawB ? JSON.parse(rawB) : []) : (Array.isArray(rawB) ? rawB : []);
    } else {
        const rawB = songData ? (songData.coros_lunes_b || []) : [];
        corosRawB = typeof rawB === 'string' ? (rawB ? JSON.parse(rawB) : []) : (Array.isArray(rawB) ? rawB : []);
    }
    for (let i = 1; i <= 4; i++) {
        const el = document.getElementById('vocal-coro-' + i + 'b');
        if (el) el.value = corosRawB[i - 1] || '';
    }

    renderVocalAudioList(vocalEditorContextDay);

    document.getElementById('vocal-editor-modal').classList.remove('hidden');
    setTimeout(() => document.getElementById('vocal-input-main').focus(), 100);
}

function renderVocalAudioList(day) {
    const list = document.getElementById('vocal-audio-list');
    if (!list) return;
    const r = repertorios.find(x => x.id === vocalEditorRepId);
    const cancionesRep = r ? r.canciones.find(x => x.id === vocalEditorSongId) : null;
    const sourceSongId = cancionesRep ? (cancionesRep.source_song_id || vocalEditorSongId) : vocalEditorSongId;
    const songAudios = [];
    if (r && r.vocalAudios) {
        r.vocalAudios.forEach(va => {
            if ((va.source_song_id || va.cancion_repertorio_id) === sourceSongId && va.dia === day) {
                songAudios.push(va);
            }
        });
    }
    const coroNames = [];
    for (let i = 1; i <= 4; i++) {
        const el = document.getElementById('vocal-coro-' + i);
        coroNames.push(el ? el.value.trim() : '');
    }
    let html = '';
    const isDom = day === 'domingo';
    const dayColor = isDom ? '#fbbf24' : '#c084fc';
    const coroColors = ['#fbbf24', '#22d3ee', '#fbbf24', '#22d3ee'];
    for (let coro = 1; coro <= 4; coro++) {
        const audioA = songAudios.find(va => va.coro_number === coro && (va.part || 'a') === 'a');
        const audioB = songAudios.find(va => va.coro_number === coro && (va.part || 'a') === 'b');
        const coroNameA = coroNames[coro - 1] || '';
        const coroNamesB = [];
        for (let i = 1; i <= 4; i++) {
            const el = document.getElementById('vocal-coro-' + i + 'b');
            coroNamesB.push(el ? el.value.trim() : '');
        }
        const coroNameB = coroNamesB[coro - 1] || '';
        const cc = coroColors[coro - 1];
        const audioKey = vocalEditorRepId + '_' + vocalEditorSongId + '_' + day + '_' + coro;
        html += '<div style="background:rgba(27,27,30,.5);border:1px solid rgba(63,63,70,.3);border-radius:8px;padding:8px 10px;margin-bottom:6px">';
        html += '<div style="font-size:.72rem;font-weight:600;color:' + cc + ';margin-bottom:6px">Coro ' + coro + (coroNameA || coroNameB ? ' — ' + esc(coroNameA || coroNameB) : '') + '</div>';
        html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">';
        // Part A
        html += '<div style="background:rgba(27,27,30,.4);border:1px solid rgba(63,63,70,.2);border-radius:6px;padding:6px">';
        html += '<div style="font-size:.6rem;color:#71717a;margin-bottom:4px;font-weight:600">Parte A</div>';
        if (audioA && audioA.audio_url) {
            html += '<div style="display:flex;align-items:center;gap:6px">';
            html += '<button class="btn-icon" data-vocal-key="' + audioKey + '_a" onclick="playVocalAudio(\'' + audioKey + '_a\',\'' + audioA.audio_url + '\')" style="color:#4ade80" title="Reproducir"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg></button>';
            html += '<div style="flex:1;min-width:0;font-size:.65rem;color:#a1a1aa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(coroNameA || 'Audio') + '</div>';
            if (canEditVocals()) {
                html += '<button class="btn-icon btn-icon-red" onclick="deleteVocalAudio(\'' + vocalEditorRepId + '\',\'' + vocalEditorSongId + '\',' + coro + ',\'' + sourceSongId + '\',\'' + day + '\',\'a\')" style="flex-shrink:0" title="Eliminar"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>';
            }
            html += '</div>';
        } else {
            html += '<div style="font-size:.65rem;color:#52525b;font-style:italic">Sin audio</div>';
            if (canEditVocals()) {
                html += '<button class="btn-icon" onclick="triggerVocalAudioUpload(\'' + vocalEditorRepId + '\',\'' + vocalEditorSongId + '\',' + coro + ',\'' + sourceSongId + '\',\'' + day + '\',\'a\')" style="color:' + dayColor + ';margin-top:2px" title="Subir audio A"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>';
            }
        }
        html += '</div>';
        // Part B
        html += '<div style="background:rgba(27,27,30,.4);border:1px solid rgba(63,63,70,.2);border-radius:6px;padding:6px">';
        html += '<div style="font-size:.6rem;color:#71717a;margin-bottom:4px;font-weight:600">Parte B</div>';
        if (audioB && audioB.audio_url) {
            html += '<div style="display:flex;align-items:center;gap:6px">';
            html += '<button class="btn-icon" data-vocal-key="' + audioKey + '_b" onclick="playVocalAudio(\'' + audioKey + '_b\',\'' + audioB.audio_url + '\')" style="color:#4ade80" title="Reproducir"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg></button>';
            html += '<div style="flex:1;min-width:0;font-size:.65rem;color:#a1a1aa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(coroNameB || 'Audio') + '</div>';
            if (canEditVocals()) {
                html += '<button class="btn-icon btn-icon-red" onclick="deleteVocalAudio(\'' + vocalEditorRepId + '\',\'' + vocalEditorSongId + '\',' + coro + ',\'' + sourceSongId + '\',\'' + day + '\',\'b\')" style="flex-shrink:0" title="Eliminar"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>';
            }
            html += '</div>';
        } else {
            html += '<div style="font-size:.65rem;color:#52525b;font-style:italic">Sin audio</div>';
            if (canEditVocals()) {
                html += '<button class="btn-icon" onclick="triggerVocalAudioUpload(\'' + vocalEditorRepId + '\',\'' + vocalEditorSongId + '\',' + coro + ',\'' + sourceSongId + '\',\'' + day + '\',\'b\')" style="color:' + dayColor + ';margin-top:2px" title="Subir audio B"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>';
            }
        }
        html += '</div>';
        html += '</div>';
        html += '</div>';
    }
    list.innerHTML = html;
}

function switchVocalTab(tab) {
    const vocesTab = document.getElementById('vocal-tab-voces');
    const audiosTab = document.getElementById('vocal-tab-audios');
    const btnVoces = document.getElementById('vtab-voces');
    const btnAudios = document.getElementById('vtab-audios');
    if (tab === 'voces') {
        vocesTab.style.display = '';
        audiosTab.style.display = 'none';
        btnVoces.classList.add('active');
        btnAudios.classList.remove('active');
    } else {
        vocesTab.style.display = 'none';
        audiosTab.style.display = '';
        btnVoces.classList.remove('active');
        btnAudios.classList.add('active');
        // Re-render audio list when switching to audios tab
        renderVocalAudioList(vocalEditorContextDay);
    }
}

function hideVocalEditor() {
    document.getElementById('vocal-editor-modal').classList.add('hidden');
    document.getElementById('vocal-input-main').value = '';
    vocalEditorDay = 'ambos';
    for (let i = 1; i <= 4; i++) {
        const el = document.getElementById('vocal-coro-' + i);
        if (el) el.value = '';
        const elB = document.getElementById('vocal-coro-' + i + 'b');
        if (elB) elB.value = '';
    }
}

async function saveVocalEditor() {
    if (!canEditVocals()) { if (!isOnline) blockIfOffline(); return; }
    const mainName = document.getElementById('vocal-input-main').value.trim();
    const isDom = vocalEditorContextDay === 'domingo';

    const coros = [];
    for (let i = 1; i <= 4; i++) {
        const el = document.getElementById('vocal-coro-' + i);
        if (el && el.value.trim()) coros.push(el.value.trim());
    }
    // Collect part B coro names
    const corosB = [];
    for (let i = 1; i <= 4; i++) {
        const el = document.getElementById('vocal-coro-' + i + 'b');
        if (el && el.value.trim()) corosB.push(el.value.trim());
    }

    if (vocalEditorMode === 'add') {
        const s = songs.find(x => x.id === vocalEditorSongId);
        const r = repertorios.find(x => x.id === vocalEditorRepId);
        if (!s || !r) return;
        const orden = r.canciones.length + 1;
        const id = 'rs' + Date.now().toString(36);
        const dia = vocalEditorDay !== 'ambos' ? vocalEditorDay : (isDom ? 'domingo' : 'lunes');
        const insertData = {
            id,
            repertorio_id: vocalEditorRepId,
            source_song_id: s.sourceId || s.id,
            dia,
            orden,
            created_at: Date.now()
        };
        if (isDom) {
            insertData.vocalista_domingo = mainName;
            insertData.coros_domingo = coros;
            insertData.coros_domingo_b = corosB;
            insertData.vocalista_lunes = '';
            insertData.coros_lunes = [];
            insertData.coros_lunes_b = [];
        } else {
            insertData.vocalista_lunes = mainName;
            insertData.coros_lunes = coros;
            insertData.coros_lunes_b = corosB;
            insertData.vocalista_domingo = '';
            insertData.coros_domingo = [];
            insertData.coros_domingo_b = [];
        }
        try {
            const { error } = await supabaseClient.from('canciones_repertorio').insert(insertData);
            if (error) throw error;
            document.getElementById('rep-song-picker').innerHTML = '';
            await loadRepertorios();
            renderRepertorios();
            hideVocalEditor();
        } catch (e) { alert('Error al guardar: ' + e.message) }
    } else {
        const updateData = {};
        if (isDom) {
            updateData.vocalista_domingo = mainName;
            updateData.coros_domingo = coros;
            updateData.coros_domingo_b = corosB;
        } else {
            updateData.vocalista_lunes = mainName;
            updateData.coros_lunes = coros;
            updateData.coros_lunes_b = corosB;
        }
        try {
            const { error } = await supabaseClient.from('canciones_repertorio').update(updateData).eq('id', vocalEditorSongId);
            if (error) throw error;
            await loadRepertorios();
            renderRepertorioView();
            hideVocalEditor();
        } catch (e) { alert('Error al guardar: ' + e.message) }
    }
logActivity('vocals_assigned', {
    day: vocalEditorContextDay,
    main: mainName,
    coros: coros,
    mode: vocalEditorMode
}, 'song', vocalEditorSongId);
}

// ============= VOCAL AUDIO UPLOAD =============
function triggerVocalAudioUpload(repId, songId, coro, sourceSongId, dia, part) {
    if (!canEditVocals()) return;
    vocalAudioUploadRepId = repId;
    vocalAudioUploadSongId = songId;
    vocalAudioUploadSourceSongId = sourceSongId || null;
    vocalAudioUploadCoro = coro;
    vocalAudioUploadDia = dia || 'domingo';
    vocalAudioUploadPart = part || 'a';
    if (isIOS()) {
        openAudioUploadMenu('vocal');
    } else {
        document.getElementById('vocal-audio-upload-input').click();
    }
}

async function handleVocalAudioUpload(e) {
    const file = e.target.files[0];
    if (!file || !vocalAudioUploadRepId || !vocalAudioUploadSongId || !vocalAudioUploadCoro) return;
    if (!canEditVocals()) { if (!isOnline) blockIfOffline(); e.target.value = ''; return }
    if (!supabaseReady) { alert('Sin conexión a Supabase'); return }

    let sourceSongId = vocalAudioUploadSourceSongId;
    if (!sourceSongId) {
        try {
            const { data: crData } = await supabaseClient.from('canciones_repertorio').select('source_song_id').eq('id', vocalAudioUploadSongId).single();
            if (crData && crData.source_song_id) sourceSongId = crData.source_song_id;
        } catch (e) {}
    }
    if (!sourceSongId) {
        const r = repertorios.find(x => x.id === vocalAudioUploadRepId);
        const cancionesRep = r ? r.canciones.find(x => x.id === vocalAudioUploadSongId) : null;
        if (cancionesRep && cancionesRep.source_song_id) sourceSongId = cancionesRep.source_song_id;
    }
    if (!sourceSongId) {
        alert('No se pudo determinar el ID de la canción. Asegúrate de que la canción esté en tu biblioteca.');
        e.target.value = '';
        return;
    }

    const filename = sourceSongId + '_coro' + vocalAudioUploadCoro + '_' + (vocalAudioUploadPart || 'a') + '_' + vocalAudioUploadDia + '.' + getAudioExtension(file);
    const storagePath = 'vocal-audios/' + filename;

    // ✅ PRIMERO: Verificar si ya existe un audio para este coro en la base de datos
    let existingAudio = null;
    try {
        const { data: existingRows } = await supabaseClient
            .from('vocal_audios')
            .select('id,audio_url,audio_path')
            .eq('source_song_id', sourceSongId)
            .eq('coro_number', vocalAudioUploadCoro)
            .eq('dia', vocalAudioUploadDia)
            .eq('part', vocalAudioUploadPart || 'a')
            .maybeSingle();
        
        if (existingRows) {
            existingAudio = existingRows;
            console.log('📌 Audio existente encontrado:', existingAudio);
        }
    } catch (e) {
        console.warn('⚠️ Error verificando audio existente:', e.message);
    }

    try {
        // ✅ SOLO eliminar si existe audio previo
        if (existingAudio) {
            // Eliminar de R2
            if (existingAudio.audio_url) {
                try {
                    let path = existingAudio.audio_url;
                    if (path.includes('supabase.co')) {
                        const match = path.match(/\/storage\/v1\/object\/public\/([^?]+)/);
                        if (match) path = match[1];
                    } else {
                        path = extractR2Key(path);
                    }
                    const deleteUrl = getR2DeleteUrl(path);
                    await r2Fetch(deleteUrl, { method: 'DELETE' });
                    console.log('✅ Audio vocal anterior eliminado de R2:', path);
                } catch (e) {
                    console.warn('⚠️ No se pudo eliminar audio_url anterior:', e.message);
                }
            }
            if (existingAudio.audio_path) {
                try {
                    const deleteUrl = getR2DeleteUrl(existingAudio.audio_path);
                    await r2Fetch(deleteUrl, { method: 'DELETE' });
                    console.log('✅ Audio vocal anterior (path) eliminado de R2:', existingAudio.audio_path);
                } catch (e) {
                    console.warn('⚠️ No se pudo eliminar audio_path anterior:', e.message);
                }
            }
        }

        const formData = new FormData();
        formData.append('file', file, filename);
        formData.append('folder', 'vocal-audios');
        formData.append('filename', filename);
        const uploadRes = await r2Fetch(R2_WORKER_URL + '/upload', { method: 'POST', body: formData });
        const uploadData = await uploadRes.json();
        if (uploadData.error) throw new Error(uploadData.error);
        let audioUrl = uploadData.url;
        if (audioUrl) audioUrl = normalizeVocalAudioUrl(audioUrl);

        // ✅ Extraer el R2 key real de la URL del worker (incluye timestamp)
        // para que coincida con el archivo subido a R2
        let actualStoragePath = storagePath;
        if (uploadData.url) {
            const r2Key = extractR2Key(uploadData.url);
            if (r2Key && r2Key !== storagePath) {
                actualStoragePath = r2Key;
                console.log('📎 R2 key real:', actualStoragePath, '(original:', storagePath, ')');
            }
        }

        if (!audioUrl || !audioUrl.includes(sourceSongId)) {
            audioUrl = SUPABASE_URL + '/storage/v1/object/public/vocal-audios/' + storagePath;
        }
        audioUrl = normalizeVocalAudioUrl(audioUrl);

        // ✅ Si existe, actualizar; si no, insertar
        if (existingAudio && existingAudio.id) {
            const { error: dbErr } = await supabaseClient
                .from('vocal_audios')
                .update({
                    audio_url: audioUrl,
                    audio_path: actualStoragePath,
                    updated_at: Date.now()
                })
                .eq('id', existingAudio.id);
            if (dbErr) throw dbErr;
        } else {
            const { error: dbErr } = await supabaseClient
                .from('vocal_audios')
                .insert({
                    cancion_repertorio_id: vocalAudioUploadSongId,
                    repertorio_id: vocalAudioUploadRepId,
                    source_song_id: sourceSongId,
                    coro_number: vocalAudioUploadCoro,
                    dia: vocalAudioUploadDia,
                    part: vocalAudioUploadPart || 'a',
                    audio_url: audioUrl,
                    audio_path: actualStoragePath,
                    updated_at: Date.now()
                });
            if (dbErr) throw dbErr;
        }

        await loadRepertorios();
        renderRepertorioView();
        showNotification('Audio del Coro ' + vocalAudioUploadCoro + ' parte ' + (vocalAudioUploadPart || 'a').toUpperCase() + ' guardado', 'success');
    } catch (err) {
        alert('Error al subir audio: ' + err.message);
    }

    logActivity('audio_uploaded', {
        type: 'vocal',
        coro: vocalAudioUploadCoro,
        dia: vocalAudioUploadDia
    }, 'vocal', sourceSongId);

    e.target.value = '';
    vocalAudioUploadCoro = null;
    vocalAudioUploadRepId = null;
    vocalAudioUploadSongId = null;
    vocalAudioUploadSourceSongId = null;
    vocalAudioUploadPart = 'a';
}

async function deleteVocalAudio(repId, songId, coro, sourceSongId, dia, part) {
    if (!canEditVocals()) return;
    if (!confirm('¿Eliminar este audio de coro?')) return;
    const audioPart = part || 'a';

    let resolvedSourceId = sourceSongId;
    if (!resolvedSourceId) {
        try {
            const { data: crData } = await supabaseClient.from('canciones_repertorio').select('source_song_id').eq('id', songId).single();
            if (crData && crData.source_song_id) resolvedSourceId = crData.source_song_id;
        } catch (e) {}
    }
    if (!resolvedSourceId) {
        const r = repertorios.find(x => x.id === repId);
        if (r) {
            const cancionesRep = r.canciones.find(x => x.id === songId);
            if (cancionesRep && cancionesRep.source_song_id) resolvedSourceId = cancionesRep.source_song_id;
        }
    }
    if (!resolvedSourceId) { resolvedSourceId = songId }

    const r = repertorios.find(x => x.id === repId);
    if (!r || !r.vocalAudios) return;

    const existing = r.vocalAudios.find(va => (va.source_song_id || va.cancion_repertorio_id) === resolvedSourceId && va.coro_number === coro && va.dia === dia && (va.part || 'a') === audioPart);
    if (!existing) return;

    try {
        // --- Eliminar de R2 correctamente ---
        if (existing.audio_url) {
            try {
                let path = existing.audio_url;
                // Si es URL de Supabase, extrae la ruta
                if (path.includes('supabase.co')) {
                    const match = path.match(/\/storage\/v1\/object\/public\/([^?]+)/);
                    if (match) path = match[1];
                } else {
                    path = extractR2Key(path);
                }
                
                // Usar la función helper para construir la URL correcta
                const deleteUrl = getR2DeleteUrl(path);
                console.log('📤 Eliminando audio vocal:', deleteUrl);
                
                const response = await r2Fetch(deleteUrl, { method: 'DELETE' });
                
                if (!response.ok) {
                    const errorText = await response.text();
                    console.warn('⚠️ No se pudo eliminar de R2:', response.status, errorText);
                } else {
                    console.log('✅ Audio vocal eliminado de R2:', path);
                }
            } catch (e) {
                console.warn('⚠️ Error eliminando audio vocal de R2:', e.message);
            }
        }
        
        if (existing.audio_path) {
            try {
                const deleteUrl = getR2DeleteUrl(existing.audio_path);
                console.log('📤 Eliminando audio vocal (path):', deleteUrl);
                
                const response = await r2Fetch(deleteUrl, { method: 'DELETE' });
                
                if (!response.ok) {
                    console.warn('⚠️ No se pudo eliminar audio_path de R2:', response.status);
                } else {
                    console.log('✅ Audio vocal (path) eliminado de R2:', existing.audio_path);
                }
            } catch (e) {
                console.warn('⚠️ Error eliminando audio_path de R2:', e.message);
            }
        }

        // Eliminar TODOS los registros duplicados de la base de datos (no solo uno)
        await supabaseClient.from('vocal_audios')
            .delete()
            .eq('source_song_id', resolvedSourceId)
            .eq('coro_number', coro)
            .eq('dia', dia)
            .eq('part', audioPart);
        await loadRepertorios();
        renderRepertorioView();
        showNotification('Audio eliminado', 'success');
        
        logActivity('audio_deleted', {
            type: 'vocal',
            coro: coro,
            dia: dia
        }, 'vocal', resolvedSourceId);
        
    } catch (err) {
        console.error('❌ Error:', err);
        alert('Error al eliminar: ' + err.message);
    }
}

// ============= PAGE NAVIGATION =============
// Mueve la campanita (un solo elemento, nunca se clona) al encabezado de la
// página que esté activa en ese momento, dentro del grupo de botones de la
// derecha si existe. En "page-add" (formulario a pantalla completa) se deja
// fuera a propósito, para no forzar ese encabezado especial de 3 columnas.
function attachNotifBellToActiveHeader() {
    const bell = document.getElementById('notif-bell-btn');
    if (!bell) return;
    const activePage = document.querySelector('.page.active');
    if (!activePage || activePage.id === 'page-add') return;
    const headerInner = activePage.querySelector('.header-inner');
    if (!headerInner) return;
    let target = headerInner;
    const last = headerInner.lastElementChild;
    if (last && last !== bell && last.querySelector('button')) target = last;
    if (bell.parentElement !== target) target.appendChild(bell);
}

function showPage(name) {
    if (name === 'add' && blockIfOffline()) return;
    const previousPage = document.querySelector('.page.active');
    if (previousPage && previousPage.id === 'page-view' && name !== 'view') {
        if (markModeSurface === 'library') closeMarkMode();
        libVocalMode = null;
    }
    if (previousPage && previousPage.id === 'page-rep-song' && name !== 'rep-song' && markModeSurface === 'repertorio') closeMarkMode();
    stopAllAudio();
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const pg = document.getElementById('page-' + name);
    if (pg) pg.classList.add('active');
    const nb = document.getElementById('nav-' + name);
    if (nb) nb.classList.add('active');
    if (name === 'library') renderLibrary();
    if (name === 'lists') renderLists();
    if (name === 'repertorios') { showConnectionStatus();
        loadRepertorios().then(() => renderRepertorios()) }
    if (name === 'repertorio') renderRepertorioView();
    if (name === 'rep-song') renderRepSongView();
    if (name === 'add') { if (!editingSongId) resetForm();
        renderKeyGrid() }
    if (name === 'view') renderView();
    if (name === 'listview') renderListView();
    attachNotifBellToActiveHeader();
    renderMarkModeUI();
    updateStickyOffsets();
}

// ============= BARRAS FIJAS Y SECCIONES DE CANCIÓN =============
// Alturas reales (header y barra anterior/siguiente) en variables CSS, para que
// las barras ancladas queden exactamente una debajo de la otra en cualquier
// dispositivo (notch, barra de estado, rotación...).
let stickyMetrics = { top: 0, bar: 0 };
function updateStickyOffsets() {
    const page = document.querySelector('.page.active');
    if (!page) return;
    const header = page.querySelector('.header');
    const nav = page.querySelector('.nav-arrows:not(.hidden)');
    const bar = page.querySelector('.song-sections:not(.hidden)');
    // Medidas con decimales (offsetHeight redondea y dejaba una rendija de ~1px) y
    // cada barra se mete 1px bajo la de arriba; la de arriba tiene mayor z-index.
    const hh = header ? header.getBoundingClientRect().height : 0;
    const nh = nav ? nav.getBoundingClientRect().height : 0;
    const navTop = Math.max(0, hh - 1);
    const barTop = nav ? navTop + nh - 1 : navTop;
    const root = document.documentElement.style;
    root.setProperty('--header-h', navTop + 'px');
    root.setProperty('--sticky-top', barTop + 'px');
    stickyMetrics = { top: barTop, bar: bar ? bar.getBoundingClientRect().height : 0 };
}

let songSectionsState = null; // { bar, items: [{ el, btn }], lockUntil, manual, active }

// ============= SECCIONES DE CANCIÓN: TABLA EN SUPABASE =============
// Tabla secciones_cancion (clave, nombre, abreviatura, visible, revisada).
// La clave la calcula normalizeSectionKey(), que DEBE dar el mismo resultado que
// public.normalize_section_key() en SQL (mayúsculas, tildes, "x2", número final y
// todo lo que va después de " - " se ignoran).
const SECTIONS_CACHE_KEY = 'cb_secciones_tabla';
const SECTIONS_TTL_MS = 5 * 60 * 1000;
const SEC_ACCENT_FROM = 'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ';
const SEC_ACCENT_TO   = 'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC';
let sectionsTable = new Map();      // clave -> { clave, nombre, abreviatura, visible, revisada }
let sectionsFetchedAt = 0;
let sectionsRefreshPromise = null;
const sectionsRegisterQueue = new Map();
const sectionsRegistered = new Set();
let sectionsFlushTimer = null;

(function loadSectionsCache() {
    try {
        const arr = JSON.parse(localStorage.getItem(SECTIONS_CACHE_KEY) || '[]');
        if (Array.isArray(arr)) arr.forEach(function(r) { if (r && r.clave) sectionsTable.set(r.clave, r) });
    } catch (e) {}
})();

function saveSectionsCache() {
    try { localStorage.setItem(SECTIONS_CACHE_KEY, JSON.stringify(Array.from(sectionsTable.values()))) } catch (e) {}
}

function normalizeSectionKey(txt) {
    let s = String(txt == null ? '' : txt).replace(/\s+[-–—]\s+.*$/, '');
    let t = '';
    for (const ch of s) { const i = SEC_ACCENT_FROM.indexOf(ch); t += i >= 0 ? SEC_ACCENT_TO.charAt(i) : ch }
    s = t.toLowerCase();
    s = s.replace(/\s*(x\s*\d+|\d+\s*x)\s*$/, '');
    s = s.replace(/[\s\-_.:]*\d+\s*$/, '');
    s = s.replace(/\s*(x\s*\d+|\d+\s*x)\s*$/, '');
    s = s.replace(/[^a-z0-9]+/g, '');
    return s || null;
}

// Nombre limpio de la sección y su número: "Puente 2 - SUBIR INTENSIDAD x2" -> { name: "Puente", num: "2" }
function sectionLabelParts(label) {
    let s = String(label == null ? '' : label).replace(/\s+[-–—]\s+.*$/, '').trim();
    s = s.replace(/\s*(x\s*\d+|\d+\s*x)\s*$/i, '');
    let num = '';
    const m = s.match(/^(.*?)[\s\-_.:]*(\d+)\s*$/);
    if (m && m[1].trim()) { s = m[1]; num = m[2] }
    s = s.replace(/\s*(x\s*\d+|\d+\s*x)\s*$/i, '').trim();
    return { name: s, num: num };
}

// "PUENTE" -> "Puente"; lo demás se deja como lo escribieron
function sectionDisplayName(name) {
    const n = String(name || '').trim();
    if (n.length > 1 && n === n.toUpperCase() && n !== n.toLowerCase()) return n.charAt(0) + n.slice(1).toLowerCase();
    return n;
}

// Abreviatura sugerida (máx. 5 caracteres) para nombres que todavía no están en la tabla
function suggestSectionAbbrev(name) {
    const base = String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    const MAP = [
        [/^intro(duccion)?$/, 'In'],
        [/^entrada$/, 'In'],
        [/^(pre[\s-]?verso|pre[\s-]?verse)$/, 'PV'],
        [/^(verso|verse|estrofa)$/, 'V'],
        [/^(pre[\s-]?coro|pre[\s-]?chorus|prechorus)$/, 'PC'],
        [/^(post[\s-]?coro|post[\s-]?chorus)$/, 'PoC'],
        [/^(coro|chorus|estribillo)$/, 'C'],
        [/^refrain$/, 'Ref'],
        [/^(puente|bridge)$/, 'P'],
        [/^interludio$/, 'Int'],
        [/^instrumental$/, 'Ins'],
        [/^(final|ending|cierre)$/, 'Fin'],
        [/^outro$/, 'Out'],
        [/^coda$/, 'Cd'],
        [/^tag$/, 'Tag'],
        [/^solo$/, 'Sol'],
        [/^(vamp|ostinato)$/, 'Vmp'],
        [/^(repetir|repite)$/, 'Rep']
    ];
    for (let i = 0; i < MAP.length; i++) { if (MAP[i][0].test(base)) return MAP[i][1] }
    const words = base.split(/[\s\-_\/]+/).filter(Boolean);
    let key;
    if (words.length > 1) key = words.slice(0, 3).map(function(w) { return w.charAt(0).toUpperCase() }).join('');
    else key = (words[0] || String(name || '?')).slice(0, 3);
    key = key.charAt(0).toUpperCase() + key.slice(1);
    return key.slice(0, 5);
}

// Fila lista para insertar en la tabla (o null si el nombre no sirve: vacío o muy largo)
function buildSectionRow(key, name) {
    const nombre = sectionDisplayName(name);
    if (!key || !nombre || nombre.length > 60) return null;
    if (normalizeSectionKey(nombre) !== key) return null; // la RLS exige que coincidan
    return { clave: key, nombre: nombre, abreviatura: suggestSectionAbbrev(name) };
}

// Todas las secciones (entre paréntesis) de una letra: Map clave -> nombre limpio
function extractSectionNamesFromLyrics(lyrics) {
    const out = new Map();
    const re = /\(([^)\n]+)\)/g;
    let m;
    while ((m = re.exec(String(lyrics || '')))) {
        const label = m[1].trim();
        const key = normalizeSectionKey(label);
        if (!key || key === 'bis') continue;
        if (!out.has(key)) out.set(key, sectionLabelParts(label).name);
    }
    return out;
}

function sectionsSignature(map) {
    return Array.from(map.values()).map(function(r) { return r.clave + '|' + r.abreviatura + '|' + (r.visible === false ? 0 : 1) }).sort().join(';');
}

// Lee la tabla (invitados también pueden). Devuelve true si algo cambió.
function refreshSectionsTable(force) {
    if (!supabaseReady || !supabaseClient || !isOnline) return Promise.resolve(false);
    if (!force && Date.now() - sectionsFetchedAt < SECTIONS_TTL_MS) return Promise.resolve(false);
    if (sectionsRefreshPromise) return sectionsRefreshPromise;
    sectionsRefreshPromise = (async function() {
        try {
            const res = await supabaseClient.from('secciones_cancion').select('clave,nombre,abreviatura,visible,revisada');
            if (res.error) throw res.error;
            sectionsFetchedAt = Date.now();
            const rows = res.data || [];
            if (rows.length === 0 && sectionsTable.size > 0) return false; // no se pisa la copia buena con una respuesta vacía
            const next = new Map();
            rows.forEach(function(r) { next.set(r.clave, r) });
            const changed = sectionsSignature(next) !== sectionsSignature(sectionsTable);
            sectionsTable = next;
            saveSectionsCache();
            return changed;
        } catch (e) {
            console.warn('secciones_cancion:', e && e.message ? e.message : e);
            return false;
        } finally {
            sectionsRefreshPromise = null;
        }
    })();
    return sectionsRefreshPromise;
}

function canRegisterSections() {
    return !!(supabaseReady && supabaseClient && isOnline && currentUser);
}

// Sección nueva: se agrega a la cola y se muestra ya con la abreviatura sugerida
function queueSectionRegistration(name) {
    const key = normalizeSectionKey(name);
    if (!key || sectionsTable.has(key) || sectionsRegistered.has(key) || !canRegisterSections()) return;
    const row = buildSectionRow(key, name);
    if (!row) return;
    sectionsRegistered.add(key);
    sectionsRegisterQueue.set(key, row);
    sectionsTable.set(key, { clave: row.clave, nombre: row.nombre, abreviatura: row.abreviatura, visible: true, revisada: false });
    clearTimeout(sectionsFlushTimer);
    sectionsFlushTimer = setTimeout(flushSectionRegistrations, 800);
}

async function flushSectionRegistrations() {
    const rows = Array.from(sectionsRegisterQueue.values());
    sectionsRegisterQueue.clear();
    if (!rows.length) return;
    if (!canRegisterSections()) { rows.forEach(function(r) { sectionsRegistered.delete(r.clave); sectionsTable.delete(r.clave) }); return }
    try {
        // ignoreDuplicates: si otra persona ya la creó, no pasa nada ni se pisa su abreviatura
        const { error } = await supabaseClient.from('secciones_cancion').upsert(rows, { onConflict: 'clave', ignoreDuplicates: true });
        if (error) throw error;
        refreshSectionsTable(true).then(function(changed) { if (changed) rebuildSongSectionsBars() });
    } catch (e) {
        console.warn('No se pudieron registrar secciones nuevas:', e && e.message ? e.message : e);
        rows.forEach(function(r) { sectionsRegistered.delete(r.clave); sectionsTable.delete(r.clave) });
    }
}

function registerSectionsFromLyrics(lyrics) {
    extractSectionNamesFromLyrics(lyrics).forEach(function(name) { queueSectionRegistration(name) });
}

function rebuildSongSectionsBars() {
    [['rep-song-lyrics', 'rep-song-sections', 'rep-song-sections-title'], ['view-lyrics', 'view-sections', 'view-sections-title']].forEach(function(ids) {
        const l = document.getElementById(ids[0]);
        if (l && l.children.length) buildSongSectionsBar(ids[0], ids[1], ids[2]);
    });
}

// Abreviaturas finales de una canción: repetidas sin número -> C1, C2, C3; si aún
// queda alguna igual se distingue con letra (V1a, V1b).
function sectionFinalAbbreviations(parts) {
    const bareCount = {};
    parts.forEach(function(p) { if (!p.num) bareCount[p.key] = (bareCount[p.key] || 0) + 1 });
    const bareSeen = {};
    const out = parts.map(function(p) {
        if (p.num) return p.key + p.num;
        if (bareCount[p.key] > 1) { bareSeen[p.key] = (bareSeen[p.key] || 0) + 1; return p.key + bareSeen[p.key] }
        return p.key;
    });
    const total = {};
    out.forEach(function(a) { total[a] = (total[a] || 0) + 1 });
    const seen = {};
    return out.map(function(a) {
        if (total[a] <= 1) return a;
        seen[a] = (seen[a] || 0) + 1;
        return a + String.fromCharCode(96 + seen[a]);
    });
}

function buildSongSectionsBar(lyricsId, barId, titleId) {
    const bar = document.getElementById(barId);
    const title = document.getElementById(titleId);
    const lyrics = document.getElementById(lyricsId);
    if (!bar || !title || !lyrics) return;
    const found = [];
    lyrics.querySelectorAll('.lyrics-section').forEach(function(el) {
        const label = (el.textContent || '').replace(/\s+/g, ' ').trim();
        const key = normalizeSectionKey(label);
        if (!key || key === 'bis') return; // "(x2)" o solo números no son secciones
        found.push({ el: el.closest('.lyrics-line') || el, label: label, key: key });
    });
    refreshSectionsTable(false).then(function(changed) { if (changed) rebuildSongSectionsBars() });

    const items = [];
    const parts = [];
    found.forEach(function(f) {
        const lp = sectionLabelParts(f.label);
        let row = sectionsTable.get(f.key);
        if (!row) { queueSectionRegistration(lp.name); row = sectionsTable.get(f.key) }
        if (row && row.visible === false) return; // el admin la marcó como "no visible"
        parts.push({ key: row ? row.abreviatura : suggestSectionAbbrev(lp.name), num: lp.num });
        items.push(f);
    });

    if (items.length < 2) {
        bar.classList.add('hidden');
        title.classList.add('hidden');
        bar.innerHTML = '';
        if (songSectionsState && songSectionsState.bar === bar) songSectionsState = null;
        updateStickyOffsets();
        return;
    }
    const abbrevs = sectionFinalAbbreviations(parts);
    bar.innerHTML = '';
    const built = items.map(function(f, i) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'song-section-chip';
        btn.textContent = abbrevs[i];
        btn.title = f.label;
        btn.addEventListener('click', function() { scrollToSongSection(i) });
        bar.appendChild(btn);
        return { el: f.el, btn: btn };
    });
    bar.classList.remove('hidden');
    title.classList.remove('hidden');
    songSectionsState = { bar: bar, items: built, lockUntil: 0, manual: -1, active: -1 };
    updateStickyOffsets();
    updateActiveSection();
}

function setActiveSection(i) {
    const st = songSectionsState;
    if (!st || st.active === i) return;
    st.active = i;
    st.items.forEach(function(it, k) { it.btn.classList.toggle('active', k === i) });
    if (i >= 0) {
        const btn = st.items[i].btn, bar = st.bar;
        bar.scrollTo({ left: btn.offsetLeft - (bar.clientWidth - btn.offsetWidth) / 2, behavior: 'smooth' });
    }
}

function scrollToSongSection(i) {
    const st = songSectionsState;
    if (!st || !st.items[i]) return;
    updateStickyOffsets();
    const y = st.items[i].el.getBoundingClientRect().top + window.pageYOffset - (stickyMetrics.top + stickyMetrics.bar + 10);
    st.lockUntil = Date.now() + 900;
    st.manual = i;
    setActiveSection(i);
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
}

function updateActiveSection() {
    const st = songSectionsState;
    if (!st || !st.bar.offsetParent) return;
    if (Date.now() < st.lockUntil) return;
    const atBottom = window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight - 4;
    if (atBottom && st.manual >= 0) { setActiveSection(st.manual); return }
    st.manual = -1;
    const line = stickyMetrics.top + st.bar.offsetHeight + 16;
    let idx = -1;
    for (let k = 0; k < st.items.length; k++) {
        if (st.items[k].el.getBoundingClientRect().top <= line) idx = k; else break;
    }
    if (atBottom) {
        // Al final de la página la última sección puede no llegar arriba: se resalta la última visible.
        for (let k = st.items.length - 1; k >= 0; k--) {
            if (st.items[k].el.getBoundingClientRect().top < window.innerHeight - 40) { idx = Math.max(idx, k); break }
        }
    }
    setActiveSection(idx);
}

(function initStickyBars() {
    let ticking = false;
    window.addEventListener('scroll', function() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(function() { ticking = false; updateActiveSection() });
    }, { passive: true });
    window.addEventListener('resize', updateStickyOffsets);
    window.addEventListener('orientationchange', updateStickyOffsets);
    if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(function() { updateStickyOffsets() });
        document.querySelectorAll('.header, .nav-arrows, .song-sections').forEach(function(el) { ro.observe(el) });
    }
})();

// ============= SEARCH =============
document.getElementById('search-input').addEventListener('input', renderLibrary);

// ============= KEYBOARD SHORTCUTS =============
document.addEventListener('keydown', function(e) {
    // Escape to close modals
    if (e.key === 'Escape') {
        const modals = document.querySelectorAll('.auth-modal.active, #vocal-editor-modal');
        modals.forEach(m => {
            if (m.id === 'auth-modal') closeAuthModal();
            else if (m.id === 'vocal-editor-modal') hideVocalEditor();
        });
    }
});

// ============= AUDIO UPLOAD INPUTS =============
document.getElementById('audio-upload-input').addEventListener('change', handleAudioUpload);
document.getElementById('vocal-audio-upload-input').addEventListener('change', handleVocalAudioUpload);

// ============= INIT =============
showConnectionStatus();
refreshSectionsTable(true).then(function(changed) { if (changed) rebuildSongSectionsBars() });
attachNotifBellToActiveHeader();

// ✅ Restaurar siempre la identidad local primero. El SDK de Supabase se carga
// desde una CDN y puede no estar disponible al abrir la PWA sin conexión.
// La sesión local permite consultar la copia almacenada; las operaciones remotas
// siguen dependiendo de conexión y autenticación válidas.
initAuth();
if (!supabaseReady) {
    let supabaseInitAttempts = 0;
    const checkSupabase = setInterval(() => {
        supabaseInitAttempts++;
        if (initializeSupabaseClient()) {
            clearInterval(checkSupabase);
            // Reintenta la inicialización ahora que el SDK está disponible;
            // initAuth conserva la identidad local si no se puede validar en nube.
            initAuth();
        } else if (supabaseInitAttempts >= 120) {
            clearInterval(checkSupabase);
        }
    }, 500);
}
loadRepertorios().then(() => renderLibrary());
// ============= GRABADORA DE AUDIO (iOS/Android) =============
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;
let recordingStartTime = null;
let audioRecordingTarget = 'song'; // 'song' (canción en Biblioteca) o 'vocal' (coro en repertorio)

async function startAudioRecording(target) {
    audioRecordingTarget = target || 'song';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showNotification('❌ Tu navegador no soporta grabación de audio.', 'error');
        return;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        // Detectar formato compatible con iOS
        const mimeTypes = [
            'audio/mp4',           // iOS Safari
            'audio/aac',           // iOS Safari
            'audio/webm',          // Android/Chrome
            'audio/ogg',           // Firefox
            'audio/wav'            // Universal
        ];
        
        let selectedType = mimeTypes.find(type => MediaRecorder.isTypeSupported(type));
        if (!selectedType) {
            selectedType = 'audio/mp4'; // Fallback para iOS
        }

        mediaRecorder = new MediaRecorder(stream, { 
            mimeType: selectedType,
            audioBitsPerSecond: 128000
        });
        
        audioChunks = [];
        isRecording = true;
        recordingStartTime = Date.now();

        mediaRecorder.ondataavailable = event => {
            if (event.data.size > 0) {
                audioChunks.push(event.data);
            }
        };

        mediaRecorder.onstop = async () => {
            isRecording = false;
            const duration = ((Date.now() - recordingStartTime) / 1000).toFixed(1);
            
            if (audioChunks.length === 0) {
                showNotification('❌ No se grabó audio.', 'error');
                return;
            }

            // Crear blob con el formato correcto
            const mimeType = mediaRecorder.mimeType || 'audio/mp4';
            const audioBlob = new Blob(audioChunks, { type: mimeType });
            
            // Determinar extensión
            let extension = 'm4a';
            if (mimeType.includes('webm')) extension = 'webm';
            else if (mimeType.includes('ogg')) extension = 'ogg';
            else if (mimeType.includes('wav')) extension = 'wav';
            else if (mimeType.includes('mp3')) extension = 'mp3';
            
            const fileName = `grabacion_${new Date().toISOString().slice(0,10)}.${extension}`;
            const file = new File([audioBlob], fileName, { type: mimeType });
            
            // Crear URL para previsualización
            const audioUrl = URL.createObjectURL(audioBlob);
            
            // Mostrar opción para usar o descartar
            showAudioRecordingPreview(file, audioUrl, duration);
            
            // Detener todas las pistas
            stream.getTracks().forEach(track => track.stop());
        };

        mediaRecorder.start(1000); // Guardar cada segundo
        showNotification('🎙️ Grabando... (toca "Detener" cuando termines)', 'success');
        
        // Mostrar botón de detener
        showRecordingControls();

    } catch (err) {
        console.error('Error al iniciar grabación:', err);
        showNotification('❌ No se pudo acceder al micrófono: ' + err.message, 'error');
    }
}

function stopAudioRecording() {
    if (mediaRecorder && isRecording) {
        mediaRecorder.stop();
        hideRecordingControls();
    }
}

function showRecordingControls() {
    // Mostrar botón de detener en la interfaz
    let controls = document.getElementById('recording-controls');
    if (!controls) {
        controls = document.createElement('div');
        controls.id = 'recording-controls';
        controls.style.cssText = `
            position: fixed;
            bottom: 100px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(239, 68, 68, 0.9);
            padding: 12px 20px;
            border-radius: 16px;
            z-index: 9999;
            display: flex;
            align-items: center;
            gap: 16px;
            box-shadow: 0 8px 30px rgba(0,0,0,0.5);
        `;
        controls.innerHTML = `
            <span style="color:#fff;font-size:.9rem;">🔴 Grabando...</span>
            <button onclick="stopAudioRecording()" style="
                background: #fff;
                border: none;
                padding: 8px 16px;
                border-radius: 8px;
                font-weight: 600;
                font-size: .8rem;
                color: #ef4444;
                cursor: pointer;
            ">Detener</button>
        `;
        document.body.appendChild(controls);
    }
}

function hideRecordingControls() {
    const controls = document.getElementById('recording-controls');
    if (controls) controls.remove();
}

function showAudioRecordingPreview(file, audioUrl, duration) {
    // Crear modal de previsualización
    const modal = document.createElement('div');
    modal.id = 'audio-preview-modal';
    modal.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,0.8);
        z-index: 10000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
    `;
    
    modal.innerHTML = `
        <div style="
            background: #27272a;
            border-radius: 16px;
            max-width: 400px;
            width: 100%;
            padding: 24px;
            border: 1px solid rgba(63,63,70,0.3);
        ">
            <h3 style="color:#fff;font-size:1rem;margin-bottom:8px;">🎙️ Grabación lista</h3>
            <p style="color:#a1a1aa;font-size:.8rem;margin-bottom:12px;">Duración: ${duration} segundos</p>
            <audio controls src="${audioUrl}" style="width:100%;margin-bottom:16px;"></audio>
            <div style="display:flex;gap:8px;">
                <button onclick="useAudioRecording()" class="btn btn-amber" style="flex:1;padding:10px;">
                    ✅ Usar grabación
                </button>
                <button onclick="discardAudioRecording()" class="btn btn-zinc" style="flex:1;padding:10px;">
                    ❌ Descartar
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // Guardar referencia global
    window._pendingAudioFile = file;
    window._pendingAudioUrl = audioUrl;
}

function useAudioRecording() {
    const file = window._pendingAudioFile;
    if (!file) return;
    
    // Simular el evento de selección de archivo
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(file);
    
    // Buscar el input correcto (canción o coro) y asignar el archivo
    const inputId = audioRecordingTarget === 'vocal' ? 'vocal-audio-upload-input' : 'audio-upload-input';
    const input = document.getElementById(inputId);
    if (input) {
        input.files = dataTransfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    
    // Cerrar modal
    closeAudioPreview();
    showNotification('✅ Grabación cargada', 'success');
}

function discardAudioRecording() {
    closeAudioPreview();
    showNotification('Grabación descartada', 'success');
}

function closeAudioPreview() {
    const modal = document.getElementById('audio-preview-modal');
    if (modal) modal.remove();
    if (window._pendingAudioUrl) {
        URL.revokeObjectURL(window._pendingAudioUrl);
        window._pendingAudioUrl = null;
    }
    window._pendingAudioFile = null;
}

function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Menú para elegir entre seleccionar archivo o grabar. target: 'song' o 'vocal'
function openAudioUploadMenu(target) {
    audioRecordingTarget = target || 'song';
    const inputId = audioRecordingTarget === 'vocal' ? 'vocal-audio-upload-input' : 'audio-upload-input';

    // Crear menú contextual
    const modal = document.createElement('div');
    modal.id = 'audio-upload-menu';
    modal.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,0.7);
        z-index: 9999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
    `;
    
    modal.innerHTML = `
        <div style="
            background: #27272a;
            border-radius: 16px;
            max-width: 320px;
            width: 100%;
            padding: 24px;
            border: 1px solid rgba(63,63,70,0.3);
        ">
            <h3 style="color:#fff;font-size:1rem;text-align:center;margin-bottom:16px;">🎵 Subir audio</h3>
            <div style="display:flex;flex-direction:column;gap:10px;">
                <button onclick="document.getElementById('${inputId}').click();closeAudioUploadMenu()" class="btn btn-amber" style="width:100%;padding:12px;">
                    📁 Seleccionar archivo
                </button>
                <button onclick="closeAudioUploadMenu();startAudioRecording('${audioRecordingTarget}')" class="btn btn-zinc" style="width:100%;padding:12px;">
                    🎙️ Grabar audio
                </button>
                <button onclick="closeAudioUploadMenu()" class="btn btn-zinc" style="width:100%;padding:10px;background:transparent;border:1px solid rgba(63,63,70,0.5);">
                    Cancelar
                </button>
            </div>
            ${isIOS() ? '<p style="color:#71717a;font-size:.65rem;text-align:center;margin-top:12px;">📱 En iOS, la grabación usa el micrófono directamente</p>' : ''}
        </div>
    `;
    
    document.body.appendChild(modal);
}

// Se mantiene por compatibilidad (subir audio de canción en Biblioteca)
function triggerAudioUploadWithRecording(songId) {
    audioUploadSongId = songId;
    openAudioUploadMenu('song');
}

function closeAudioUploadMenu() {
    const modal = document.getElementById('audio-upload-menu');
    if (modal) modal.remove();
}
// ============= PWA =============
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    showInstallBanner();
    showInstallFloat()
});

function isStandalone() { return window.matchMedia('(display-mode:standalone)').matches || window.navigator.standalone === true }

function showInstallFloat() {
    if (isStandalone()) return;
    const btn = document.getElementById('install-float-btn');
    if (btn) btn.style.display = 'flex'
}

function handleInstallClick() {
    if (isIOS()) { document.getElementById('ios-install-modal').style.display = 'flex' } else { installApp() }
}

function showInstallBanner() {
    if (!deferredPrompt) return;
    const c = document.getElementById('install-banner-container');
    if (c && !c.innerHTML) {
        c.innerHTML = '<div class="install-banner" onclick="installApp()"><div style="font-size:24px">📱</div><div class="install-banner-text"><div class="install-banner-title">Instalar Repertorios RL</div><div class="install-banner-desc">Añadir a pantalla de inicio para usar como app</div></div><button class="install-banner-btn">Instalar</button></div>';
        showInstallFloat()
    }
}

async function installApp() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    document.getElementById('install-banner-container').innerHTML = '';
    document.getElementById('install-float-btn').style.display = 'none'
}

window.addEventListener('appinstalled', () => {
    document.getElementById('install-banner-container').innerHTML = '';
    document.getElementById('install-float-btn').style.display = 'none';
    deferredPrompt = null
});

if (isIOS() && !isStandalone()) {
    setTimeout(() => {
        const btn = document.getElementById('install-float-btn');
        if (btn) btn.style.display = 'flex'
    }, 2000)
}

// ============= SERVICE WORKER =============
if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
        // updateViaCache:none evita que el propio sw.js o sus imports se
        // resuelvan desde la caché HTTP del navegador durante el update.
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function(registration) {
            console.log('[PWA] Service Worker registered, scope:', registration.scope);

            // Forzar chequeo de actualizaciones periódicamente
            setInterval(function() { registration.update() }, 10000);

            // Caso: ya hay un SW esperando (instalado en una visita anterior)
            if (registration.waiting && navigator.serviceWorker.controller) {
                if (confirm('Hay una nueva versión disponible. ¿Actualizar ahora?')) {
                    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
                }
            }

            registration.addEventListener('updatefound', function() {
                var newWorker = registration.installing;
                if (newWorker) {
                    newWorker.addEventListener('statechange', function() {
                        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                            if (confirm('Hay una nueva versión disponible. ¿Actualizar ahora?')) {
                                newWorker.postMessage({ type: 'SKIP_WAITING' });
                                // ❌ NO recargar aquí. El listener controllerchange lo hará.
                            }
                        }
                    });
                }
            });
        }).catch(function(err) {
            console.log('[PWA] Service Worker registration failed:', err);
        });
    });

    // ✅ Esto se dispara DESPUÉS de que el SW nuevo tomó el control.
    // Aquí sí recargamos, con la certeza de que la próxima carga
    // vendrá servida por el SW nuevo.
    var refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', function() {
        if (!refreshing) {
            refreshing = true;
            window.location.reload();
        }
    });
}
