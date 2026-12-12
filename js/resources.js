// @ts-check

/**
 * @typedef {'audio' | 'tutorial' | 'ubicacion' | 'otro'} ResourceCategory
 * @typedef {{
 *   category: ResourceCategory;
 *   title: string;
 *   description: string;
 *   url: string;
 * }} ResourceItem
 */

const GROUPS = [
  { key: 'reuniones', title: '📋 Reuniones',        action: 'Abrir' },
  { key: 'audio',     title: '🎵 Música y Audios',  action: 'Abrir audio' },
  { key: 'tutorial',  title: '🎬 Tutoriales',       action: 'Ver' },
  { key: 'imagen',    title: '🖼️ Imágenes',         action: 'Ver' },
  { key: 'ubicacion', title: '📍 Ubicaciones',      action: 'Abrir mapa' },
  { key: 'otro',      title: '📄 Otros materiales', action: 'Abrir enlace' }
];

/** @param {string} str */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Extrae el ID si es un enlace de archivo de Google Drive
 * @param {string} url
 */
function getDriveFileId(url) {
  const match = url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
  return match ? match[1] : null;
}

/**
 * Comprueba si la URL apunta directamente a un archivo de audio
 * @param {string} url
 */
function isDirectAudio(url) {
  return /\.(mp3|m4a|ogg|wav|aac)(\?.*)?$/i.test(url);
}

/** @param {ResourceItem} item */
function renderAudioCard(item) {
  const driveId = getDriveFileId(item.url);
  const safeUrl = escapeHtml(item.url);

  let playerHtml = '';
  if (isDirectAudio(item.url)) {
    playerHtml = `
      <audio class="audio-player" controls preload="none" src="${safeUrl}">
        Tu navegador no soporta la reproducción de audio.
      </audio>
    `;
  } else if (driveId) {
    playerHtml = `
      <div class="audio-drive-wrap">
        <iframe
          class="audio-drive-frame"
          src="https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview"
          allow="autoplay"
          loading="lazy"
          title="${escapeHtml(item.title)}"
        ></iframe>
      </div>
    `;
  } else {
    playerHtml = `
      <a class="resource-external-btn" href="${safeUrl}" target="_blank" rel="noopener noreferrer">
        Escuchar enlace →
      </a>
    `;
  }

  return `
    <article class="resource-card resource-card--audio">
      <div class="resource-info">
        <h3 class="resource-title">${escapeHtml(item.title)}</h3>
        ${item.description ? `<p class="resource-desc">${escapeHtml(item.description)}</p>` : ''}
      </div>
      ${playerHtml}
    </article>
  `;
}

/**
 * @param {string} containerId
 * @param {ResourceItem[]} resources
 */
export function renderResources(containerId, resources) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!resources || !resources.length) {
    container.innerHTML = `<div class="state-msg">Todavía no hay audios ni tutoriales publicados.</div>`;
    return;
  }

  const sectionsHtml = GROUPS.map(group => {
    const items = resources.filter(r => r.category === group.key);
    if (!items.length) return '';

    const cardsHtml = items.map(item => {
      if (group.key === 'audio') return renderAudioCard(item);
      return `
        <a class="resource-card" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">
          <div class="resource-info">
            <h3 class="resource-title">${escapeHtml(item.title)}</h3>
            ${item.description ? `<p class="resource-desc">${escapeHtml(item.description)}</p>` : ''}
          </div>
          <span class="resource-action">${group.action} →</span>
        </a>
      `;
    }).join('');

    return `
      <details class="resource-accordion">
        <summary class="resource-accordion-header">
          <span class="resource-group-title">${group.title}</span>
          <span class="resource-accordion-meta">
            <span class="resource-count">${items.length}</span>
            <span class="resource-chevron" aria-hidden="true">▾</span>
          </span>
        </summary>
        <div class="resource-grid">${cardsHtml}</div>
      </details>
    `;
  }).join('');

  container.innerHTML = sectionsHtml;

  // Pausa automáticamente otros <audio> cuando empieza a sonar uno
  const players = container.querySelectorAll('audio');
  players.forEach(player => {
    player.addEventListener('play', () => {
      players.forEach(other => {
        if (other !== player && !other.paused) other.pause();
      });
    });
  });
}