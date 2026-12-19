// js/formations.js
(function (global) {
  const STORAGE_KEY_PINNED = 'rda_formations_pinned_v1';

  const state = {
    rows: [],
    dances: [],
    activeDance: '',
    search: '',
    inverted: false,
    selectedPerson: null, // { name, baile, fila, col }
    pinned: loadPinned(),
    showSummary: false,
    container: null,
  };

  function loadPinned() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_PINNED) || '[]');
      return Array.isArray(saved) ? saved.slice(0, 4) : [];
    } catch {
      return [];
    }
  }

  function savePinned() {
    try {
      localStorage.setItem(STORAGE_KEY_PINNED, JSON.stringify(state.pinned));
    } catch {}
  }

  function normalize(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\benma\b/g, 'emma')
      .replace(/\bnoah\b/g, 'noa')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function splitSlot(cellValue) {
    if (!cellValue) return [];
    return String(cellValue)
      .split('+')
      .map(s => s.trim())
      .filter(Boolean);
  }

  function matchesSearch(name) {
    if (!state.search) return false;
    return normalize(name).includes(normalize(state.search));
  }

  function isPinned(name) {
    const norm = normalize(name);
    return state.pinned.some(p => normalize(p) === norm);
  }

  function togglePin(name) {
    const norm = normalize(name);
    const exists = state.pinned.findIndex(p => normalize(p) === norm);
    if (exists >= 0) {
      state.pinned.splice(exists, 1);
    } else {
      if (state.pinned.length >= 4) state.pinned.shift();
      state.pinned.push(name);
    }
    savePinned();
    render();
  }

  function getDanceRows(danceName) {
    return state.rows
      .filter(r => r.baile === danceName)
      .sort((a, b) => a.fila - b.fila);
  }

  function getNeighbors(rowList, targetRow, colKey) {
    const idx = rowList.findIndex(r => r.fila === targetRow.fila);
    const prev = idx > 0 ? rowList[idx - 1] : null;
    const next = idx >= 0 && idx < rowList.length - 1 ? rowList[idx + 1] : null;

    const colOrder = ['izq', 'cen', 'der'];
    const cIdx = colOrder.indexOf(colKey);

    let leftNeighbor = '—';
    let rightNeighbor = '—';

    if (cIdx === 0) {
      rightNeighbor = targetRow.cen || targetRow.der || '—';
    } else if (cIdx === 1) {
      leftNeighbor = targetRow.izq || '—';
      rightNeighbor = targetRow.der || '—';
    } else if (cIdx === 2) {
      leftNeighbor = targetRow.cen || targetRow.izq || '—';
    }

    return {
      front: prev ? (prev[colKey] || prev.cen || '—') : 'Cabeza de bloque',
      back: next ? (next[colKey] || next.cen || '—') : 'Cierre de bloque',
      left: leftNeighbor,
      right: rightNeighbor,
    };
  }

  function getPersonAppearances(name) {
    const target = normalize(name);
    const results = [];

    state.dances.forEach(dance => {
      const rows = getDanceRows(dance);
      rows.forEach(row => {
        const cols = [
          { key: 'izq', label: 'Izquierda' },
          { key: 'cen', label: row.tipo === 'punta' ? 'Punta de flecha' : 'Centro' },
          { key: 'der', label: 'Derecha' },
        ];
        cols.forEach(col => {
          const people = splitSlot(row[col.key]);
          if (people.some(p => normalize(p) === target)) {
            results.push({
              baile: dance,
              bloque: row.bloque,
              fila: row.fila,
              posicion: col.label,
              companeros: [row.izq, row.cen, row.der].filter(Boolean).join(' · '),
              neighbors: getNeighbors(rows, row, col.key),
            });
          }
        });
      });
    });

    return results;
  }

  function renderDirectionMarker(position) {
    const isFrontOfMarch =
      (!state.inverted && position === 'top') ||
      (state.inverted && position === 'bottom');

    if (isFrontOfMarch) {
      const arrow = state.inverted ? '▼' : '▲';
      const subtitle = state.inverted
        ? 'Avance hacia ti · Vista del público'
        : 'Avance hacia delante · Vista desde fila';

      return `
        <div class="fm-march-banner ${state.inverted ? 'is-down' : 'is-up'}" aria-label="Dirección de la marcha">
          <div class="fm-march-chevrons" aria-hidden="true">
            <span>${arrow}</span><span>${arrow}</span><span>${arrow}</span>
          </div>
          <div class="fm-march-copy">
            <strong>DIRECCIÓN DE LA MARCHA</strong>
            <small>${subtitle}</small>
          </div>
          <div class="fm-march-chevrons" aria-hidden="true">
            <span>${arrow}</span><span>${arrow}</span><span>${arrow}</span>
          </div>
        </div>
      `;
    }

    return `
      <div class="fm-march-tail">
        <span>Cola del bloque</span>
      </div>
    `;
  }

  function renderSlot(cellValue, row, colKey) {
    const people = splitSlot(cellValue);
    if (!people.length) return `<div class="fm-slot fm-slot--empty"></div>`;

    const isDouble = people.length > 1;
    const isPunta = row.tipo === 'punta' && colKey === 'cen';

    const pills = people
      .map(name => {
        const active =
          state.selectedPerson &&
          state.selectedPerson.baile === row.baile &&
          state.selectedPerson.fila === row.fila &&
          state.selectedPerson.col === colKey &&
          normalize(state.selectedPerson.name) === normalize(name);

        const match = matchesSearch(name);
        const pinned = isPinned(name);

        const classes = [
          'fm-person',
          isPunta ? 'fm-person--punta' : '',
          active ? 'is-selected' : '',
          match ? 'is-match' : '',
          pinned ? 'is-pinned' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return `
          <button
            type="button"
            class="${classes}"
            data-fm-select
            data-name="${esc(name)}"
            data-fila="${row.fila}"
            data-col="${colKey}"
          >
            ${isPunta ? '<span class="fm-punta-tag">▲ Punta</span>' : ''}
            <span>${esc(name)}</span>
            ${pinned ? '<span class="fm-star" aria-label="Fijado">★</span>' : ''}
          </button>
        `;
      })
      .join('');

    return `<div class="fm-slot ${isDouble ? 'fm-slot--double' : ''}">${pills}</div>`;
  }

  function renderGrid() {
    const rawRows = getDanceRows(state.activeDance);
    if (!rawRows.length) {
      return `<p class="fm-empty">No hay filas cargadas para este baile.</p>`;
    }

    const displayRows = state.inverted ? [...rawRows].reverse() : rawRows;
    const colKeys = state.inverted ? ['der', 'cen', 'izq'] : ['izq', 'cen', 'der'];

    let lastBlock = null;
    let html = renderDirectionMarker('top');

    displayRows.forEach(row => {
      if (row.bloque && row.bloque !== lastBlock) {
        html += `<div class="fm-block-title">${esc(row.bloque)}</div>`;
        lastBlock = row.bloque;
      }

      const isPunta = row.tipo === 'punta';
      const isTwoCols = !isPunta && !row.cen;

      if (isPunta) {
        html += `
          <div class="fm-row fm-row--punta">
            <span class="fm-row-num">${row.fila}</span>
            <div class="fm-row-cells fm-row-cells--punta">
              ${renderSlot(row.cen, row, 'cen')}
            </div>
          </div>
        `;
      } else if (isTwoCols) {
        const leftKey = colKeys[0];
        const rightKey = colKeys[2];
        html += `
          <div class="fm-row">
            <span class="fm-row-num">${row.fila}</span>
            <div class="fm-row-cells fm-row-cells--2col">
              ${renderSlot(row[leftKey], row, leftKey)}
              ${renderSlot(row[rightKey], row, rightKey)}
            </div>
          </div>
        `;
      } else {
        html += `
          <div class="fm-row">
            <span class="fm-row-num">${row.fila}</span>
            <div class="fm-row-cells fm-row-cells--3col">
              ${colKeys.map(k => renderSlot(row[k], row, k)).join('')}
            </div>
          </div>
        `;
      }
    });

    html += renderDirectionMarker('bottom');

    return html;
  }

  function renderInspector() {
    if (!state.selectedPerson) return '';
    const { name, fila, col } = state.selectedPerson;
    const rows = getDanceRows(state.activeDance);
    const row = rows.find(r => r.fila === fila);
    if (!row) return '';

    const n = getNeighbors(rows, row, col);
    const pinned = isPinned(name);

    return `
      <div class="fm-inspector">
        <div class="fm-inspector-head">
          <div>
            <strong>${esc(name)}</strong>
            <span class="fm-inspector-sub">Fila ${fila} · ${esc(row.bloque)}</span>
          </div>
          <div class="fm-inspector-actions">
            <button type="button" class="fm-btn-sm" data-fm-pin="${esc(name)}">
              ${pinned ? '★ Quitar' : '☆ Fijar'}
            </button>
            <button type="button" class="fm-btn-sm fm-btn-accent" data-fm-summary="${esc(name)}">
              Ver sus bailes
            </button>
            <button type="button" class="fm-btn-close" data-fm-close-inspector aria-label="Cerrar">✕</button>
          </div>
        </div>
        <div class="fm-neighbors">
          <div><span>Delante</span><strong>${esc(n.front)}</strong></div>
          <div><span>Detrás</span><strong>${esc(n.back)}</strong></div>
          <div><span>Izquierda</span><strong>${esc(n.left)}</strong></div>
          <div><span>Derecha</span><strong>${esc(n.right)}</strong></div>
        </div>
      </div>
    `;
  }

  function renderSummaryModal() {
    if (!state.showSummary) return '';
    const targets = state.showSummary === '__PINNED__'
      ? state.pinned
      : [state.showSummary];

    const body = !targets.length
      ? `<p class="fm-empty">Toca cualquier nombre y pulsa <strong>☆ Fijar</strong> para guardar hasta 4 miembros aquí.</p>`
      : targets
          .map(name => {
            const apps = getPersonAppearances(name);
            return `
              <div class="fm-summary-person">
                <h4>${esc(name)}</h4>
                ${apps
                  .map(
                    a => `
                  <div class="fm-summary-card">
                    <div class="fm-summary-top">
                      <strong>${esc(a.baile)}</strong>
                      <span>Fila ${a.fila} · ${esc(a.posicion)}</span>
                    </div>
                    <div class="fm-summary-meta">
                      ${esc(a.bloque)} · Delante: <em>${esc(a.neighbors.front)}</em>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>
            `;
          })
          .join('');

    return `
      <div class="fm-modal-backdrop" data-fm-close-summary>
        <div class="fm-modal" onclick="event.stopPropagation()">
          <div class="fm-modal-head">
            <h3>Resumen de bailes</h3>
            <button type="button" class="fm-btn-close" data-fm-close-summary>✕</button>
          </div>
          <div class="fm-modal-body">${body}</div>
        </div>
      </div>
    `;
  }

  function render() {
    if (!state.container) return;

    const tabs = state.dances
      .map(
        d => `
        <button
          type="button"
          class="fm-tab ${d === state.activeDance ? 'is-active' : ''}"
          data-fm-dance="${esc(d)}"
        >${esc(d)}</button>
      `
      )
      .join('');

    const pinnedBar = state.pinned.length
      ? `
        <div class="fm-pinned-bar">
          <span>Fijados:</span>
          ${state.pinned
            .map(p => `<button type="button" class="fm-chip" data-fm-summary="${esc(p)}">★ ${esc(p)}</button>`)
            .join('')}
          <button type="button" class="fm-chip fm-chip--all" data-fm-summary="__PINNED__">📋 Todos</button>
        </div>
      `
      : '';

    state.container.innerHTML = `
      <div class="fm-wrapper">
        <div class="fm-toolbar">
          <input
            type="search"
            class="fm-search"
            placeholder="Buscar nombre..."
            value="${esc(state.search)}"
            data-fm-search
          />
          <button type="button" class="fm-btn ${state.inverted ? 'is-active' : ''}" data-fm-invert>
            ⇅ Invertir
          </button>
        </div>

        ${pinnedBar}

        <div class="fm-tabs" role="tablist">${tabs}</div>

        <div class="fm-stage ${state.inverted ? 'is-inverted' : 'is-normal'}">${renderGrid()}</div>

        ${renderInspector()}
      </div>
    `;

    let modalRoot = document.getElementById('fm-modal-root');
    if (!modalRoot) {
      modalRoot = document.createElement('div');
      modalRoot.id = 'fm-modal-root';
      document.body.appendChild(modalRoot);
    }
    modalRoot.innerHTML = renderSummaryModal();

    bindEvents();
  }

  function bindEvents() {
    const root = state.container;

    const searchInput = root.querySelector('[data-fm-search]');
    if (searchInput) {
      searchInput.addEventListener('input', e => {
        state.search = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const nextInput = state.container.querySelector('[data-fm-search]');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(pos, pos);
        }
      });
    }

    root.querySelector('[data-fm-invert]')?.addEventListener('click', () => {
      state.inverted = !state.inverted;
      render();
    });

    root.querySelectorAll('[data-fm-dance]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeDance = btn.dataset.fmDance;
        state.selectedPerson = null;
        render();
      });
    });

    root.querySelectorAll('[data-fm-select]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedPerson = {
          name: btn.dataset.name,
          baile: state.activeDance,
          fila: Number(btn.dataset.fila),
          col: btn.dataset.col,
        };
        render();
      });
    });

    root.querySelector('[data-fm-pin]')?.addEventListener('click', e => {
      togglePin(e.currentTarget.dataset.fmPin);
    });

    root.querySelectorAll('[data-fm-summary]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.showSummary = btn.dataset.fmSummary;
        render();
      });
    });

    root.querySelector('[data-fm-close-inspector]')?.addEventListener('click', () => {
      state.selectedPerson = null;
      render();
    });

    document.getElementById('fm-modal-root')?.querySelectorAll('[data-fm-close-summary]').forEach(el => {
      el.addEventListener('click', () => {
        state.showSummary = false;
        render();
      });
    });
  }

  function mount(containerOrSelector, rows) {
    state.container =
      typeof containerOrSelector === 'string'
        ? document.querySelector(containerOrSelector)
        : containerOrSelector;

    if (!state.container) return;

    state.rows = Array.isArray(rows) ? rows : [];
    state.dances = [...new Set(state.rows.map(r => r.baile))];
    if (!state.activeDance || !state.dances.includes(state.activeDance)) {
      state.activeDance = state.dances[0] || '';
    }
    render();
  }

  global.FormationsView = { mount };
})(window);