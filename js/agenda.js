// @ts-check

/**
 * @typedef {'ensayo' | 'taller' | 'evento'} EventCategory
 * @typedef {{
 *   id: string;
 *   title: string;
 *   start: string;
 *   end: string;
 *   allDay: boolean;
 *   location: string;
 *   description: string;
 *   category: EventCategory;
 * }} CalendarEvent
 */

export const CATEGORIES = {
  ensayo: { label: '💃🏽 Ensayos', title: 'ENSAYOS' },
  taller: { label: '✂️ Talleres', title: 'TALLERES' },
  evento: { label: '🎭 Eventos', title: 'EVENTOS' }
};

/** @type {number[]} */
let timers = [];

export function clearAgendaTimers() {
  timers.forEach(clearInterval);
  timers = [];
}

/**
 * @param {string} title
 * @returns {EventCategory}
 */
export function detectCategory(title) {
  const t = title.toLowerCase();
  if (t.includes('💃') || t.includes('ensayo')) return 'ensayo';
  if (t.includes('✂') || t.includes('taller')) return 'taller';
  return 'evento';
}

/**
 * @param {string} filter
 * @param {number} count
 */
function getSpotlightLabel(filter, count) {
  const plural = count > 1;
  /** @type {Record<string, string>} */
  const labels = {
    ensayo: plural ? 'Próximos ensayos' : 'Próximo ensayo',
    taller: plural ? 'Próximos talleres' : 'Próximo taller',
    evento: plural ? 'Próximos eventos' : 'Próximo evento',
    todos:  plural ? 'Próximos eventos' : 'Próximo evento'
  };
  return labels[filter] || (plural ? 'Próximos eventos' : 'Próximo evento');
}

/** @param {string} str */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** @param {string} html */
function formatDescription(html) {
  if (!html) return '';
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  tmp.querySelectorAll('script, style, iframe, object').forEach(el => el.remove());
  tmp.querySelectorAll('a').forEach(a => {
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
  });
  return tmp.innerHTML.trim();
}

/** @param {CalendarEvent} ev */
function formatTimeRange(ev) {
  const start = new Date(ev.start);
  const end = new Date(ev.end);
  const weekday = start.toLocaleDateString('es-ES', { weekday: 'long' });
  if (ev.allDay) return `${weekday} · Todo el día`;
  const sTime = start.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const eTime = end.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return `${weekday} · ${sTime} – ${eTime}`;
}

/**
 * @param {string} containerId
 * @param {CalendarEvent[]} events
 * @param {string} filterKey
 */
export function renderSpotlightInto(containerId, events, filterKey) {
  const el = document.getElementById(containerId);
  if (!el) return;

  const now = new Date();
  const upcoming = events.filter(ev => new Date(ev.end) > now);

  if (!upcoming.length) {
    el.innerHTML = filterKey === 'todos'
      ? `<div class="spotlight"><div class="spotlight-label">Agenda al día</div><div style="font-size:0.88rem;color:var(--muted);margin-top:6px;">No hay eventos próximos programados.</div></div>`
      : '';
    return;
  }

  const firstStart = new Date(upcoming[0].start);
  const targetDayKey = firstStart.toDateString();
  const isToday = targetDayKey === now.toDateString();
  const sameDayEvents = upcoming.filter(ev => new Date(ev.start).toDateString() === targetDayKey);
  const fullDate = firstStart.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateLabel = fullDate.charAt(0).toUpperCase() + fullDate.slice(1);

  const itemsHtml = sameDayEvents.map(ev => {
    const s = new Date(ev.start);
    const e = new Date(ev.end);
    const timeStr = ev.allDay
      ? 'Todo el día'
      : `${s.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} – ${e.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
    return `
      <div class="spotlight-item">
        <span class="spotlight-item-title">${escapeHtml(ev.title)}</span>
        <span class="spotlight-item-time">${timeStr}</span>
      </div>`;
  }).join('');

  const cdId = `cd-${containerId}`;
  el.innerHTML = `
    <div class="spotlight">
      <div class="spotlight-top">
        <span class="spotlight-label">${getSpotlightLabel(filterKey, sameDayEvents.length)}</span>
        <span class="spotlight-date">
          ${isToday ? '<span class="today-badge">HOY</span>' : ''}
          <span>${dateLabel}</span>
        </span>
      </div>
      <div class="spotlight-items">${itemsHtml}</div>
      <div class="countdown" id="${cdId}"></div>
    </div>
  `;

 function updateCountdown() {
    const diff = firstStart.getTime() - Date.now();
    const cdEl = document.getElementById(cdId);
    if (!cdEl) return;

    if (diff <= 0) {
      cdEl.innerHTML = `<div class="cd-box"><span class="cd-num">¡HOY!</span><span class="cd-lbl">En curso</span></div>`;
      return;
    }

    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);

    const parts = [];
    if (days > 0) {
      parts.push(`<div class="cd-box"><span class="cd-num">${days}</span><span class="cd-lbl">${days === 1 ? 'Día' : 'Días'}</span></div>`);
    }
    if (hours > 0) {
      parts.push(`<div class="cd-box"><span class="cd-num">${hours}</span><span class="cd-lbl">${hours === 1 ? 'Hora' : 'Horas'}</span></div>`);
    }
    if (mins > 0 || parts.length === 0) {
      const minText = mins === 0 ? '< 1' : String(mins);
      parts.push(`<div class="cd-box"><span class="cd-num">${minText}</span><span class="cd-lbl">Min</span></div>`);
    }

    cdEl.innerHTML = parts.join('');
  }

  updateCountdown();
  timers.push(window.setInterval(updateCountdown, 60000));
}

/**
 * @param {string} containerId
 * @param {CalendarEvent[]} events
 */
export function renderEventsList(containerId, events) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!events.length) {
    container.innerHTML = `<div class="state-msg">No hay eventos programados en esta categoría por ahora.</div>`;
    return;
  }

  // Agrupa eventos por día local (YYYY-M-D) manteniendo el orden cronológico
  /** @type {Map<string, CalendarEvent[]>} */
  const groups = new Map();
  for (const ev of events) {
    const d = new Date(ev.start);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const list = groups.get(key) || [];
    list.push(ev);
    groups.set(key, list);
  }

  container.innerHTML = Array.from(groups.values()).map(dayEvents => {
    dayEvents.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

    const firstStart = new Date(dayEvents[0].start);
    const day = firstStart.getDate();
    const month = firstStart.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');

    const itemsHtml = dayEvents.map(ev => {
      const cleanDesc = ev.description ? formatDescription(ev.description) : '';

      return `
        <div class="event-subitem">
          <div class="event-header">
            <span class="cat-tag">${CATEGORIES[ev.category].label}</span>
            <h3 class="event-title">${escapeHtml(ev.title)}</h3>
          </div>
          <div class="event-time">${formatTimeRange(ev)}</div>
          ${cleanDesc ? `<div class="event-desc">${cleanDesc}</div>` : ''}
          ${ev.location ? `<div class="event-location">📍 ${escapeHtml(ev.location)}</div>` : ''}
        </div>
      `;
    }).join('');

    return `
      <article class="event-card">
        <div class="date-badge">
          <span class="date-day">${day}</span>
          <span class="date-month">${month}</span>
        </div>
        <div class="event-body">
          ${itemsHtml}
        </div>
      </article>
    `;
  }).join('');
}