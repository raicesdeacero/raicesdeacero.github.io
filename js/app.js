// @ts-check

import { startConfetti, burstConfetti } from './confetti.js';
import { renderResources } from './resources.js';
import {
  CATEGORIES,
  detectCategory,
  renderSpotlightInto,
  renderEventsList,
  clearAgendaTimers
} from './agenda.js';

const API_URL = 'https://script.google.com/macros/s/AKfycbyA9VOXsXKTwPbxBoddQlUVmhKKL26usj81WyM6onRX6Lu3JecrmWsqaTPcXCf0-sks6g/exec';
const STORAGE_KEY = 'raices_group_key';
const DISMISSED_NOTICES_KEY = 'raices_dismissed_notices';

/** @type {import('./agenda.js').CalendarEvent[]} */
let allEvents = [];
/** @type {string | null} */
let activeTab = null;
/** @type {any} */
let deferredPrompt = null;
/** @type {import('./resources.js').ResourceItem[]} */
let allResources = [];

// === 1. SERVICE WORKER + INSTALACIÓN PWA ===
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

const installBtn = document.getElementById('install-btn');

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn?.classList.add('visible');
});

installBtn?.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  if (outcome === 'accepted') {
    installBtn.classList.remove('visible');
  }
  deferredPrompt = null;
});

// === 2. NAVEGACIÓN Y TRANSICIONES ===
/** @param {Element | null} el */
function playEnterAnim(el) {
  if (!el) return;
  el.classList.remove('anim-enter');
  void /** @type {HTMLElement} */ (el).offsetWidth;
  el.classList.add('anim-enter');
}

/** @param {string} tab */
function switchTab(tab) {
  if (tab === activeTab && allEvents.length) {
    const scroller = tab === 'inicio'
      ? document.querySelector('.landing-scroll')
      : document.getElementById('agenda-scroll');
    scroller?.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  activeTab = tab;
  clearAgendaTimers();

  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.classList.toggle('active', /** @type {HTMLElement} */ (btn).dataset.tab === tab);
  });

  const viewInicio = document.getElementById('view-inicio');
  const viewAgenda = document.getElementById('view-agenda');
  const viewRecursos = document.getElementById('view-recursos');

  if (tab === 'inicio') {
    viewInicio?.classList.add('active');
    viewAgenda?.classList.remove('active');
    viewRecursos?.classList.remove('active');
    playEnterAnim(viewInicio);
    renderSpotlightInto('home-spotlight', allEvents, 'todos');
    return;
  }

  if (tab === 'recursos') {
    viewInicio?.classList.remove('active');
    viewAgenda?.classList.remove('active');
    viewRecursos?.classList.add('active');
    const scrollEl = document.getElementById('recursos-scroll');
    if (scrollEl) scrollEl.scrollTop = 0;
    playEnterAnim(document.querySelector('#view-recursos .container'));
    renderResources('recursos-list', allResources);
    return;
  }

  viewInicio?.classList.remove('active');
  viewRecursos?.classList.remove('active');
  viewAgenda?.classList.add('active');

  const categoryKey = /** @type {import('./agenda.js').EventCategory} */ (tab);
  const agendaTitle = document.getElementById('agenda-title');
  const agendaScroll = document.getElementById('agenda-scroll');
  const header = document.querySelector('#view-agenda .page-header');

  if (agendaTitle) agendaTitle.textContent = CATEGORIES[categoryKey].title;
  if (agendaScroll) agendaScroll.scrollTop = 0;

  if (header) {
    header.classList.remove('anim-shimmer');
    void /** @type {HTMLElement} */ (header).offsetWidth;
    header.classList.add('anim-shimmer');
  }

  playEnterAnim(agendaTitle);
  playEnterAnim(document.querySelector('#view-agenda .container'));

  const filtered = allEvents.filter(ev => ev.category === categoryKey);
  renderSpotlightInto('agenda-spotlight', filtered, categoryKey);
  renderEventsList('events', filtered);
}

document.querySelectorAll('.nav-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = /** @type {HTMLElement} */ (btn).dataset.tab;
    if (!tab) return;
    if (tab !== activeTab) {
      const rect = btn.getBoundingClientRect();
      burstConfetti(rect.left + rect.width / 2, rect.top);
    }
    switchTab(tab);
  });
});

// === 3. VALIDACIÓN DE CLAVE Y ARRANQUE ===
/**
 * @param {string} key
 * @param {boolean} [isAuto]
 */
async function tryLogin(key, isAuto = false) {
  const btn = /** @type {HTMLButtonElement | null} */ (document.getElementById('auth-btn'));
  const errEl = document.getElementById('auth-error');
  const gate = document.getElementById('auth-gate');

  if (btn) {
    btn.disabled = true;
    btn.textContent = 'COMPROBANDO...';
  }
  if (errEl) errEl.textContent = '';

  try {
    const res = await fetch(`${API_URL}?key=${encodeURIComponent(key)}`);
    const data = await res.json();

    if (data.error === 'unauthorized') {
      localStorage.removeItem(STORAGE_KEY);
      gate?.classList.remove('hidden');
      if (errEl) {
        errEl.textContent = isAuto
          ? 'La clave del grupo ha cambiado. Introdúcela de nuevo.'
          : 'Clave incorrecta. Revísala e inténtalo de nuevo.';
      }
      return;
    }
    if (data.error) throw new Error(data.error);

    localStorage.setItem(STORAGE_KEY, key);
    allEvents = (data.events || []).map((/** @type {any} */ ev) => ({
      ...ev,
      category: detectCategory(ev.title)
    }));

    allResources = data.resources || [];
    renderNotices(data.notices);

    gate?.classList.add('hidden');
    document.getElementById('app-shell')?.classList.remove('locked');
    document.getElementById('bottom-nav')?.classList.remove('locked');

    switchTab('inicio');
    startConfetti();
  } catch {
    if (errEl) errEl.textContent = 'Error de conexión. Inténtalo en unos segundos.';
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'ENTRAR';
    }
  }
}

document.getElementById('auth-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const input = /** @type {HTMLInputElement | null} */ (document.getElementById('auth-input'));
  const key = input?.value.trim();
  if (key) tryLogin(key, false);
});

const savedKey = localStorage.getItem(STORAGE_KEY);
if (savedKey) {
  tryLogin(savedKey, true);
}

/** @param {{ text: string; type: 'urgente' | 'info' }} notice */
function getNoticeId(notice) {
  return `${notice.type}:${notice.text.trim()}`;
}

/** @returns {Set<string>} */
function getDismissedNotices() {
  try {
    const raw = localStorage.getItem(DISMISSED_NOTICES_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

/** @param {Set<string>} ids */
function saveDismissedNotices(ids) {
  try {
    localStorage.setItem(DISMISSED_NOTICES_KEY, JSON.stringify([...ids]));
  } catch {}
}

/**
 * @param {{ text: string; type: 'urgente' | 'info' }} notice
 * @param {() => void} [onClose]
 */
function createNoticeBanner(notice, onClose) {
  const banner = document.createElement('div');
  banner.className = `notice-banner is-${notice.type}`;
  banner.setAttribute('role', onClose ? 'alert' : 'note');

  const iconEl = document.createElement('span');
  iconEl.className = 'notice-icon';
  iconEl.textContent = notice.type === 'urgente' ? '⚠️' : '📢';

  const textEl = document.createElement('span');
  textEl.className = 'notice-text';
  textEl.textContent = notice.text;

  banner.append(iconEl, textEl);

  if (onClose) {
    const closeBtn = document.createElement('button');
    closeBtn.className = 'notice-close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Cerrar aviso');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', onClose);
    banner.appendChild(closeBtn);
  }

  return banner;
}

/**
 * @param {Array<{ text: string; type: 'urgente' | 'info' }> | undefined} notices
 */
function renderNotices(notices) {
  const container = document.getElementById('notices-container');
  if (!container) return;

  container.replaceChildren();

  const validNotices = (notices || []).filter(n => n && n.text);
  if (!validNotices.length) {
    container.hidden = true;
    return;
  }

  // Limpia del almacenamiento los avisos que ya se hayan borrado de la Sheet
  const activeIds = new Set(validNotices.map(getNoticeId));
  const dismissed = getDismissedNotices();
  let cleaned = false;
  for (const id of dismissed) {
    if (!activeIds.has(id)) {
      dismissed.delete(id);
      cleaned = true;
    }
  }
  if (cleaned) saveDismissedNotices(dismissed);

  const unread = [];
  const read = [];
  for (const notice of validNotices) {
    if (dismissed.has(getNoticeId(notice))) {
      read.push(notice);
    } else {
      unread.push(notice);
    }
  }

  // 1. Avisos nuevos / sin cerrar
  for (const notice of unread) {
    const banner = createNoticeBanner(notice, () => {
      dismissed.add(getNoticeId(notice));
      saveDismissedNotices(dismissed);
      renderNotices(validNotices);
    });
    container.appendChild(banner);
  }

  // 2. Desplegable discreto con los avisos ya cerrados
  if (read.length) {
    const details = document.createElement('details');
    details.className = 'dismissed-notices';

    const summary = document.createElement('summary');
    summary.className = 'dismissed-notices-toggle';
    summary.textContent = `🔔 Avisos leídos (${read.length})`;

    const list = document.createElement('div');
    list.className = 'dismissed-notices-list';
    for (const notice of read) {
      list.appendChild(createNoticeBanner(notice));
    }

    details.append(summary, list);
    container.appendChild(details);
  }

  container.hidden = false;
}