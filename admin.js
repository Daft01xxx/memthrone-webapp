/* ============================================================
   Meme Throne · admin.js v2 — sticker-themed admin panel.

   Two columns:
   - Left: tokens roster (add new, list, delete)
   - Right: 7 match cards. Click slot → modal listing tokens →
     click token → assigned to that slot. Status pills + winner toggle
     by clicking the slot's crown badge.
   ============================================================ */

(() => {
  'use strict';

  /* ─── State ─── */
  const state = {
    tokens: [],
    matches: {},
    champion: null,
    pending:  null,   // { matchKey, side }
  };

  /* ─── Helpers ─── */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = (n) => typeof n === 'number' ? n.toLocaleString('ru-RU') : '—';

  const STAGES = {
    q1: '1/4 финала · Матч 1',
    q2: '1/4 финала · Матч 2',
    q3: '1/4 финала · Матч 3',
    q4: '1/4 финала · Матч 4',
    s1: 'Полуфинал · Матч 1',
    s2: 'Полуфинал · Матч 2',
    f:  'ФИНАЛ',
  };
  const ORDER = ['q1','q2','q3','q4','s1','s2','f'];

  /* ─── API ─── */
  const api = {
    state:      () => fetch('/api/tournament').then(r => r.json()),
    tokens:     () => fetch('/api/admin/tokens', { credentials: 'same-origin' }).then(handle),
    addToken:   (body) => fetch('/api/admin/tokens', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(handle),
    delToken:   (slug) => fetch(`/api/admin/tokens/${slug}`, {
      method: 'DELETE', credentials: 'same-origin',
    }).then(handle),
    matchUpdate: (key, body) => fetch(`/api/admin/match/${key}`, {
      method: 'PUT', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(handle),
    assignToken: (key, side, name) => fetch(`/api/admin/match/${key}/assign`, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ side, token_name: name }),
    }).then(handle),
    setChampion: (champion) => fetch('/api/admin/champion', {
      method: 'PUT', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ champion }),
    }).then(handle),
  };

  async function handle(r) {
    if (r.ok) return r.json();
    const txt = await r.text();
    let msg = `HTTP ${r.status}`;
    try { msg = JSON.parse(txt).detail || msg; } catch (_) {}
    throw new Error(msg);
  }

  /* ─── Toast ─── */
  const toast = (msg, isErr = false) => {
    const el = $('[data-toast]'); if (!el) return;
    el.textContent = msg;
    el.classList.toggle('is-err', isErr);
    el.classList.add('is-show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('is-show'), 2400);
  };

  /* ═══════ TOKENS PANEL ═══════ */

  const renderTokens = () => {
    const list = $('[data-tokens-list]');
    const count = $('[data-tokens-count]');
    if (count) count.textContent = state.tokens.length;
    if (!list) return;
    if (!state.tokens.length) {
      list.innerHTML = '<p class="tp-empty">Пока ни одного токена. Добавь первый ↑</p>';
      return;
    }
    list.innerHTML = state.tokens.map(t => `
      <div class="tp-token" data-token="${esc(t.slug)}">
        <div class="tp-token-emoji">${esc(t.emoji || '🎟')}</div>
        <span class="tp-token-name">${esc(t.name)}</span>
        <span class="tp-token-league lg-${esc(t.league || 'bronze')}">${esc(t.league || 'bronze')}</span>
        <button class="tp-token-del" data-del-token="${esc(t.slug)}" title="Удалить">✕</button>
      </div>
    `).join('');

    list.querySelectorAll('[data-del-token]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const slug = btn.dataset.delToken;
        const token = state.tokens.find(t => t.slug === slug);
        if (!token) return;
        if (!confirm(`Удалить токен "${token.name}"?`)) return;
        // Animate out
        const row = btn.closest('.tp-token');
        row?.classList.add('is-removing');
        setTimeout(async () => {
          try {
            await api.delToken(slug);
            state.tokens = state.tokens.filter(t => t.slug !== slug);
            renderTokens();
            toast(`Токен "${token.name}" удалён`);
          } catch (err) {
            toast(`Ошибка: ${err.message}`, true);
            row?.classList.remove('is-removing');
          }
        }, 280);
      });
    });
  };

  const setupAddToken = () => {
    const form = $('[data-add-token]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const name   = (fd.get('name') || '').trim();
      const emoji  = (fd.get('emoji') || '').trim();
      const league = fd.get('league') || 'bronze';
      if (!name) return;
      try {
        const tok = await api.addToken({ name, emoji: emoji || null, league });
        state.tokens.push(tok);
        renderTokens();
        form.reset();
        $('.tp-name').focus();
        toast(`+ ${name} (${league})`);
      } catch (err) {
        toast(`Ошибка: ${err.message}`, true);
      }
    });
  };

  /* ═══════ MATCHES PANEL ═══════ */

  const renderMatches = () => {
    const grid = $('[data-matches-grid]');
    if (!grid) return;
    grid.innerHTML = ORDER.map(key => matchCardHTML(key, state.matches[key])).join('');
    grid.querySelectorAll('[data-match]').forEach(card => bindMatchCard(card));
  };

  const matchCardHTML = (key, m) => {
    if (!m) m = { teamA: {}, teamB: {}, status: 'pending' };
    const isFinal = key === 'f';
    const stateClass = m.status === 'active' ? 'is-active' : (m.status === 'done' ? 'is-done' : '');
    const slotHTML = (side) => {
      const team = side === 'A' ? m.teamA : m.teamB;
      const name = team?.name;
      const votes = team?.votes || 0;
      const winner = team?.winner === true;
      const tok = state.tokens.find(t => t.name === name);
      const emoji = tok?.emoji || (name ? '🎟' : '➕');
      return `
        <div class="mc-slot ${name ? 'is-filled' : ''} ${winner ? 'is-winner' : ''}"
             data-slot="${side}">
          ${winner ? '<span class="mc-slot-crown">👑</span>' : ''}
          <div class="mc-slot-emoji">${esc(emoji)}</div>
          ${name
            ? `<span class="mc-slot-name">${esc(name)}</span>
               <span class="mc-slot-votes">${fmt(votes)} 🗳</span>`
            : `<span class="mc-slot-empty">слот ${side}</span>`}
        </div>
      `;
    };
    return `
      <article class="mc-card ${isFinal ? 'is-final' : ''} ${stateClass}" data-match="${esc(key)}">
        <header class="mc-head">
          <span class="mc-stage">${esc(STAGES[key] || key.toUpperCase())}</span>
          <span class="mc-key">${esc(key.toUpperCase())}</span>
        </header>
        <div class="mc-slots">
          ${slotHTML('A')}
          <span class="mc-vs">VS</span>
          ${slotHTML('B')}
        </div>
        <div class="mc-status">
          <button class="mc-status-btn is-pending ${m.status === 'pending' ? 'is-on' : ''}" data-status="pending">Ожидание</button>
          <button class="mc-status-btn is-active  ${m.status === 'active'  ? 'is-on' : ''}" data-status="active">Идёт</button>
          <button class="mc-status-btn is-done    ${m.status === 'done'    ? 'is-on' : ''}" data-status="done">Завершён</button>
        </div>
      </article>
    `;
  };

  const bindMatchCard = (card) => {
    const key = card.dataset.match;

    // Slot click → open assign modal (or toggle winner with shift-click)
    card.querySelectorAll('[data-slot]').forEach(slot => {
      slot.addEventListener('click', (e) => {
        const side = slot.dataset.slot;
        if (e.shiftKey) {
          toggleWinner(key, side);
        } else {
          openAssignModal(key, side);
        }
      });
      // Right-click → toggle winner
      slot.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        toggleWinner(key, side);
      });
    });

    // Status buttons
    card.querySelectorAll('[data-status]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const status = btn.dataset.status;
        try {
          const m = await api.matchUpdate(key, { status });
          state.matches[key] = m;
          renderMatches();
          toast(`${STAGES[key]} → ${status}`);
        } catch (err) {
          toast(`Ошибка: ${err.message}`, true);
        }
      });
    });
  };

  const toggleWinner = async (key, side) => {
    const m = state.matches[key] || {};
    const cur = side === 'A' ? m.teamA?.winner : m.teamB?.winner;
    const newVal = cur === true ? null : true;  // toggle on/off
    const body = side === 'A'
      ? { teamA: { winner: newVal }, teamB: { winner: newVal === true ? false : null } }
      : { teamB: { winner: newVal }, teamA: { winner: newVal === true ? false : null } };
    try {
      const updated = await api.matchUpdate(key, body);
      state.matches[key] = updated;
      renderMatches();
      const tname = side === 'A' ? updated.teamA?.name : updated.teamB?.name;
      toast(newVal ? `🏆 Победитель: ${tname || '?'}` : 'Победитель сброшен');
    } catch (err) {
      toast(`Ошибка: ${err.message}`, true);
    }
  };

  /* ═══════ Token assign modal ═══════ */

  const openAssignModal = (key, side) => {
    state.pending = { key, side };
    $('[data-am-stage]').textContent = STAGES[key] || key.toUpperCase();
    $('[data-am-slot]').textContent = `Слот ${side} (${side === 'A' ? 'левый' : 'правый'})`;

    const grid = $('[data-am-tokens]');
    if (state.tokens.length === 0) {
      grid.innerHTML = '<p class="empty-state">Сначала добавь токены слева</p>';
    } else {
      grid.innerHTML = state.tokens.map(t => `
        <button class="am-token" data-am-pick="${esc(t.name)}">
          <div class="am-token-emoji">${esc(t.emoji || '🎟')}</div>
          <span class="am-token-name">${esc(t.name)}</span>
        </button>
      `).join('');
      grid.querySelectorAll('[data-am-pick]').forEach(btn => {
        btn.addEventListener('click', () => assignTokenToSlot(btn.dataset.amPick));
      });
    }
    $('[data-assign-modal]').classList.add('is-open');
    $('[data-assign-modal]').setAttribute('aria-hidden', 'false');
  };

  const closeAssignModal = () => {
    state.pending = null;
    $('[data-assign-modal]').classList.remove('is-open');
    $('[data-assign-modal]').setAttribute('aria-hidden', 'true');
  };

  const assignTokenToSlot = async (tokenName) => {
    if (!state.pending) return;
    const { key, side } = state.pending;
    try {
      const m = await api.assignToken(key, side, tokenName);
      state.matches[key] = m;
      renderMatches();
      toast(`${tokenName} → ${STAGES[key]} · ${side}`);
      closeAssignModal();
    } catch (err) {
      toast(`Ошибка: ${err.message}`, true);
    }
  };

  const clearSlot = async () => {
    if (!state.pending) return;
    const { key, side } = state.pending;
    try {
      const body = side === 'A' ? { teamA: { name: '' } } : { teamB: { name: '' } };
      const m = await api.matchUpdate(key, body);
      state.matches[key] = m;
      renderMatches();
      toast(`Слот ${side} очищен`);
      closeAssignModal();
    } catch (err) {
      toast(`Ошибка: ${err.message}`, true);
    }
  };

  /* ═══════ Champion form ═══════ */

  const setupChampion = () => {
    const form = $('[data-champion-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const champion = (fd.get('champion') || '').trim();
      try {
        await api.setChampion(champion || null);
        state.champion = champion || null;
        toast(champion ? `Чемпион: ${champion}` : 'Чемпион сброшен');
      } catch (err) {
        toast(`Ошибка: ${err.message}`, true);
      }
    });
  };

  /* ═══════ Boot ═══════ */

  const refresh = async () => {
    const [tournament, tokens] = await Promise.all([
      api.state(),
      api.tokens().catch(() => ({ tokens: [] })),
    ]);
    state.matches = tournament.matches || {};
    state.champion = tournament.champion;
    state.tokens = tokens.tokens || [];
    renderTokens();
    renderMatches();
    const champ = $('[data-champion-input]');
    if (champ && state.champion) champ.value = state.champion;
  };

  const boot = async () => {
    setupAddToken();
    setupChampion();

    $('[data-am-close]')?.addEventListener('click', closeAssignModal);
    $('[data-am-cancel]')?.addEventListener('click', closeAssignModal);
    $('[data-am-clear]')?.addEventListener('click', clearSlot);
    $('[data-assign-modal]')?.addEventListener('click', e => {
      if (e.target === $('[data-assign-modal]')) closeAssignModal();
    });

    $('[data-refresh]')?.addEventListener('click', () => refresh().then(() => toast('Обновлено')));

    try {
      await refresh();
      // Hint: show shortcut tip on first load
      if (!localStorage.getItem('mt_admin_tip_seen')) {
        setTimeout(() => {
          toast('Tip: shift+click или ПКМ по слоту = победитель');
          localStorage.setItem('mt_admin_tip_seen', '1');
        }, 1200);
      }
    } catch (err) {
      toast(`Ошибка загрузки: ${err.message}`, true);
    }
  };

  boot();
})();
