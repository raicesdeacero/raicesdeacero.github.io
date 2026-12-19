// @ts-check

/**
 * @typedef {'reuniones' | 'audio' | 'video' | 'tutorial' | 'imagen' | 'ubicacion' | 'otro'} ResourceCategory
 * @typedef {{
 *   category: ResourceCategory | string;
 *   title: string;
 *   description: string;
 *   url: string;
 * }} ResourceItem
 */

// En Recursos general ya no duplicamos Audios ni Vídeos (tienen su sección unificada)
const GROUPS = [
  { key: 'reuniones', title: '📋 Reuniones',        action: 'Abrir' },
  { key: 'tutorial',  title: '🎓 Tutoriales',       action: 'Ver' },
  { key: 'imagen',    title: '🖼️ Imágenes',         action: 'Ver' },
  { key: 'ubicacion', title: '📍 Ubicaciones',      action: 'Abrir mapa' },
  { key: 'otro',      title: '📄 Otros materiales', action: 'Abrir enlace' }
];

/** @param {string} str */
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** @param {string} cat */
export function normalizeResourceCategory(cat) {
  const c = String(cat || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

  if (c.includes('video')) return 'video';
  if (c.includes('audio')) return 'audio';
  if (c.includes('reunion')) return 'reuniones';
  if (c.includes('tutorial')) return 'tutorial';
  if (c.includes('imagen')) return 'imagen';
  if (c.includes('ubicacion')) return 'ubicacion';
  return c || 'otro';
}

/** @param {ResourceItem} item */
export function getMediaKey(item) {
  const refMatch = String(item.description || '').match(/\[ref:([^\]]+)\]/i);
  if (refMatch) return refMatch[1].trim().toLowerCase();

  return String(item.title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(audio|audios|video|videos|instrumental|ensayo|desfile|actuacion|completo|completa)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Extrae el ID si es un enlace de archivo de Google Drive
 * @param {string} url
 */
function getDriveFileId(url) {
  const match = String(url || '').match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
  return match ? match[1] : null;
}

/**
 * @param {string} url
 */
function getYouTubeId(url) {
  const match = String(url || '').match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

/**
 * Comprueba si la URL apunta directamente a un archivo de audio
 * @param {string} url
 */
function isDirectAudio(url) {
  return /\.(mp3|m4a|ogg|wav|aac)(\?.*)?$/i.test(String(url || ''));
}

/** @param {ResourceItem} item */
function renderAudioPlayer(item) {
  const driveId = getDriveFileId(item.url);
  const safeUrl = escapeHtml(item.url);

  if (isDirectAudio(item.url)) {
    return `
      <div class="media-subitem">
        <audio class="audio-player" controls preload="none" src="${safeUrl}">
          Tu navegador no soporta la reproducción de audio.
        </audio>
      </div>
    `;
  }

  if (driveId) {
    return `
      <div class="media-subitem">
        <div class="audio-drive-wrap">
          <iframe
            class="audio-drive-frame"
            src="https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview"
            allow="autoplay"
            loading="lazy"
            title="${escapeHtml(item.title)}"
          ></iframe>
        </div>
      </div>
    `;
  }

  return `
    <div class="media-subitem">
      <a class="resource-external-btn" href="${safeUrl}" target="_blank" rel="noopener noreferrer">
        Escuchar enlace →
      </a>
    </div>
  `;
}

/**
 * @param {ResourceItem} item
 * @param {boolean} showSubTitle
 */
function renderVideoPlayer(item, showSubTitle) {
  const ytId = getYouTubeId(item.url);
  const driveId = getDriveFileId(item.url);
  const safeUrl = escapeHtml(item.url);

  let embedHtml = '';
  if (ytId) {
    embedHtml = `
      <div class="video-frame-wrap">
        <iframe
          src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}"
          title="${escapeHtml(item.title)}"
          loading="lazy"
          allowfullscreen
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        ></iframe>
      </div>
    `;
  } else if (driveId) {
    embedHtml = `
      <div class="video-frame-wrap">
        <iframe
          src="https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview"
          title="${escapeHtml(item.title)}"
          loading="lazy"
          allowfullscreen
        ></iframe>
      </div>
    `;
  } else {
    embedHtml = `
      <a class="resource-external-btn" href="${safeUrl}" target="_blank" rel="noopener noreferrer">
        Ver vídeo externo →
      </a>
    `;
  }

  return `
    <div class="media-subitem">
      ${showSubTitle && item.title ? `<p class="media-subitem-title">${escapeHtml(item.title)}</p>` : ''}
      ${embedHtml}
    </div>
  `;
}

/**
 * Renderiza el resto de categorías en Recursos (sin repetir audios ni vídeos)
 * @param {string} containerId
 * @param {ResourceItem[]} resources
 */
export function renderResources(containerId, resources) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const normalized = (resources || []).map(r => ({
    ...r,
    category: normalizeResourceCategory(r.category)
  }));

  const sectionsHtml = GROUPS.map(group => {
    const items = normalized.filter(r => r.category === group.key);
    if (!items.length) return '';

    const cardsHtml = items.map(item => `
      <a class="resource-card" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">
        <div class="resource-info">
          <h3 class="resource-title">${escapeHtml(item.title)}</h3>
          ${item.description ? `<p class="resource-desc">${escapeHtml(item.description)}</p>` : ''}
        </div>
        <span class="resource-action">${group.action} →</span>
      </a>
    `).join('');

    return `
      <details class="resource-accordion">
        <summary class="resource-accordion-header">
          <span class="resource-group-title">${group.title}</span>
          <span class="resource-accordion-meta">
            <span class="resource-count">${items.length}</span>
            <span class="resource-chevron" aria-hidden="true">
              <svg viewBox="0 0 20 20" width="14" height="14" fill="none">
                <path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </span>
          </span>
        </summary>
        <div class="resource-grid">${cardsHtml}</div>
      </details>
    `;
  }).join('');

  container.innerHTML = sectionsHtml;
}

/**
 * Renderiza la sección única combinada de Audios y Vídeos
 * @param {string} containerId
 * @param {ResourceItem[]} resources
 */
export function renderPairedMedia(containerId, resources) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const normalized = (resources || []).map(r => ({
    ...r,
    category: normalizeResourceCategory(r.category)
  }));

  /** @type {Map<string, { key: string; title: string; description: string; audios: ResourceItem[]; videos: ResourceItem[] }>} */
  const pairsMap = new Map();

  for (const item of normalized) {
    if (item.category !== 'audio' && item.category !== 'video') continue;
    const key = getMediaKey(item) || item.title.toLowerCase();
    if (!pairsMap.has(key)) {
      pairsMap.set(key, {
        key,
        title: item.title,
        description: item.description || '',
        audios: [],
        videos: []
      });
    }
    const entry = /** @type {{ key: string; title: string; description: string; audios: ResourceItem[]; videos: ResourceItem[] }} */ (
      pairsMap.get(key)
    );
    if (item.category === 'audio') {
      entry.audios.push(item);
      entry.title = item.title;
      if (item.description) entry.description = item.description;
    } else if (item.category === 'video') {
      entry.videos.push(item);
      if (!entry.description && item.description) entry.description = item.description;
    }
  }

  const entries = [...pairsMap.values()];
  if (!entries.length) {
    container.innerHTML = `<div class="state-msg">No hay audios ni vídeos publicados.</div>`;
    return;
  }

  container.innerHTML = `
    <div class="media-pairs-list">
      ${entries.map(entry => {
        const hasAudio = entry.audios.length > 0;
        const hasVideo = entry.videos.length > 0;
        const defaultMode = hasAudio ? 'audio' : 'video';

        const audioHtml = hasAudio
          ? entry.audios.map(a => renderAudioPlayer(a)).join('')
          : '';
        const videoHtml = hasVideo
          ? entry.videos.map(v => renderVideoPlayer(v, entry.videos.length > 1)).join('')
          : '';

        return `
          <section class="media-pair-card" data-media-key="${escapeHtml(entry.key)}">
            <div class="media-pair-head">
              <div class="resource-info">
                <h3 class="resource-title">${escapeHtml(entry.title)}</h3>
                ${entry.description ? `<p class="resource-desc">${escapeHtml(entry.description)}</p>` : ''}
              </div>
              <div class="media-pair-switch">
                ${hasAudio ? `<button type="button" class="fm-btn-sm ${defaultMode === 'audio' ? 'is-active' : ''}" data-mode="audio">🎵 Audio</button>` : ''}
                ${hasVideo ? `<button type="button" class="fm-btn-sm ${defaultMode === 'video' ? 'is-active' : ''}" data-mode="video">🎬 Vídeo${entry.videos.length > 1 ? ` (${entry.videos.length})` : ''}</button>` : ''}
              </div>
            </div>
            <div class="media-pane media-pane--audio" ${defaultMode === 'audio' ? '' : 'hidden'}>${audioHtml}</div>
            <div class="media-pane media-pane--video" ${defaultMode === 'video' ? '' : 'hidden'}>${videoHtml}</div>
          </section>
        `;
      }).join('')}
    </div>
  `;

  const cards = [...container.querySelectorAll('.media-pair-card')];
  cards.forEach(card => {
    const el = /** @type {HTMLElement} */ (card);
    el.querySelectorAll('[data-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = /** @type {'audio' | 'video'} */ (/** @type {HTMLElement} */ (btn).dataset.mode);
        const audioPane = /** @type {HTMLElement | null} */ (el.querySelector('.media-pane--audio'));
        const videoPane = /** @type {HTMLElement | null} */ (el.querySelector('.media-pane--video'));
        if (audioPane) audioPane.hidden = mode !== 'audio';
        if (videoPane) videoPane.hidden = mode !== 'video';
        el.querySelectorAll('[data-mode]').forEach(b => {
          b.classList.toggle('is-active', /** @type {HTMLElement} */ (b).dataset.mode === mode);
        });
        if (mode === 'video') {
          el.querySelectorAll('audio').forEach(a => a.pause());
        }
      });
    });
  });

  // Pausa otros <audio> cuando empieza a sonar uno
  const players = [...container.querySelectorAll('audio')];
  players.forEach(player => {
    player.addEventListener('play', () => {
      players.forEach(other => {
        if (other !== player && !other.paused) other.pause();
      });
    });
  });
}