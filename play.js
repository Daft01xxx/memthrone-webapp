/* ============================================================
   Meme Throne · play.js — NFT-purchase arena.

   Brief:
     - 40 NFT per match × 20 TON each
     - Buy NFT = 1 vote for one team in that match
     - Match closes when 40 NFT sold or admin marks done
     - Winner's token bought back + distributed to all match buyers
     - Final: champion token burnt forever

   Flow:
     1. POST /api/play/init  → cookie session + nickname
     2. GET  /api/tournament → render active matches as buy cards
     3. Click "Купить NFT за 20 TON" → modal confirms team + price
     4. Confirm → POST /api/play/buy {match_key, team_side}
        (real TON Connect tx will plug in here when treasury is set)
     5. Increment vote count optimistically + refetch
   ============================================================ */

(() => {
  'use strict';

  const STAGES = {
    q1: '1/4 · Матч 1', q2: '1/4 · Матч 2', q3: '1/4 · Матч 3', q4: '1/4 · Матч 4',
    s1: 'Полуфинал · 1', s2: 'Полуфинал · 2',
    f:  'ФИНАЛ',
  };

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const fmt = (n) => typeof n === 'number' ? n.toLocaleString('ru-RU') : '—';
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  /* ─── State ─── */
  const state = {
    buyer: null,
    matches: {},
    pendingPurchase: null, // { match_key, team_side, team_name }
  };

  /* ─── API ─── */
  const api = {
    init: (nickname, wallet) => fetch('/api/play/init', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname: nickname || null, wallet: wallet || null }),
    }).then(r => r.json()),

    me: () => fetch('/api/play/me', { credentials: 'same-origin' })
      .then(r => r.ok ? r.json() : null),

    buy: (match_key, team_side, wallet, tx_hash) => fetch('/api/play/buy', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ match_key, team_side, wallet: wallet || null, tx_hash: tx_hash || null }),
    }).then(async r => {
      if (!r.ok) {
        const t = await r.text();
        let msg = `HTTP ${r.status}`;
        try { msg = JSON.parse(t).detail || msg; } catch (_) {}
        throw new Error(msg);
      }
      return r.json();
    }),

    leaderboard: () => fetch('/api/play/leaderboard').then(r => r.json()),

    tournament: () => fetch('/api/tournament').then(r => r.json()),
  };

  /* ─── Toast ─── */
  const showToast = (msg, isErr = false) => {
    const el = $('[data-toast]'); if (!el) return;
    el.textContent = msg;
    el.classList.toggle('is-err', isErr);
    el.classList.add('is-show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('is-show'), 2400);
  };

  /* ─── Buyer state render ─── */
  const renderBuyer = (b) => {
    if (!b) return;
    state.buyer = b;
    $('[data-nickname]').textContent = b.nickname;
    const myTotal = (b.purchases || []).reduce((s, p) => s + p.count, 0);
    $('[data-my-nft]').textContent = fmt(myTotal);
    $('[data-my-spent]').textContent = fmt(myTotal * 20);
  };

  /* ─── Match card rendering ─── */
  const matchCardHTML = (key, m, myPurchases) => {
    const a = m.teamA || {};
    const b = m.teamB || {};
    const va = a.votes || 0;
    const vb = b.votes || 0;
    const tot = va + vb;
    const cap = m.nft_per_match || 40;
    const remaining = Math.max(0, cap - tot);
    const pa = tot > 0 ? Math.round((va / tot) * 100) : 50;
    const pb = 100 - pa;

    // Highlight if user already bought from this match
    const myA = myPurchases.find(p => p.match_key === key && p.team_side === 'A')?.count || 0;
    const myB = myPurchases.find(p => p.match_key === key && p.team_side === 'B')?.count || 0;

    const isFinal = key === 'f';
    const soldOut = remaining === 0;
    const closed  = m.status !== 'active';

    return `
      <article class="ma-card ${isFinal ? 'is-final' : ''}" data-match-card="${key}">
        <div class="ma-head">
          <span class="ma-stage">${STAGES[key] || key.toUpperCase()}</span>
          <span class="ma-status">● Идёт голосование</span>
        </div>

        <div class="ma-bar" aria-hidden="true">
          <div class="ma-bar-a" style="width: ${pa}%"></div>
          <div class="ma-bar-b" style="width: ${pb}%"></div>
        </div>
        <div class="ma-progress">
          <span>Продано <strong>${tot}/${cap}</strong> NFT</span>
          <span>${tot * 20} TON в пуле</span>
        </div>

        <div class="ma-teams">
          <div class="ma-team team-a">
            ${myA ? `<span class="ma-mine">Куплено · ${myA}</span>` : ''}
            <span class="ma-team-name">${esc(a.name || 'TBD')}</span>
            <div class="ma-team-meta">
              <span>${pa}% голосов</span>
              <span><strong>${fmt(va)}</strong> NFT</span>
            </div>
            <button class="ma-buy" data-buy="A" ${soldOut || closed ? 'disabled' : ''}>
              <span class="ma-buy-icon">💎</span>
              <span>Купить за</span>
              <span class="ma-buy-price"><span class="ma-buy-price-amt">20</span> TON</span>
            </button>
          </div>

          <div class="ma-team team-b">
            ${myB ? `<span class="ma-mine">Куплено · ${myB}</span>` : ''}
            <span class="ma-team-name">${esc(b.name || 'TBD')}</span>
            <div class="ma-team-meta">
              <span>${pb}% голосов</span>
              <span><strong>${fmt(vb)}</strong> NFT</span>
            </div>
            <button class="ma-buy" data-buy="B" ${soldOut || closed ? 'disabled' : ''}>
              <span class="ma-buy-icon">💎</span>
              <span>Купить за</span>
              <span class="ma-buy-price"><span class="ma-buy-price-amt">20</span> TON</span>
            </button>
          </div>
        </div>
      </article>
    `;
  };

  let lastRenderSig = '';
  const renderMatches = (data) => {
    const matches = data.matches || {};
    state.matches = matches;
    const my = state.buyer?.purchases || [];

    const arena = $('[data-match-arena]');
    if (!arena) return;

    // Only render active matches with both team names set
    const active = Object.entries(matches).filter(([_, m]) =>
      m.status === 'active' && m.teamA?.name && m.teamB?.name
    );

    if (active.length === 0) {
      arena.innerHTML = '<p class="ma-empty">Нет активных матчей. Жди старта голосования.</p>';
      lastRenderSig = '';
      return;
    }

    // Order: f goes last (full-width), quarters/semis first
    active.sort(([a], [b]) => {
      const order = { q1: 1, q2: 2, q3: 3, q4: 4, s1: 5, s2: 6, f: 7 };
      return (order[a] || 99) - (order[b] || 99);
    });

    const sig = JSON.stringify(active) + JSON.stringify(my);
    if (sig === lastRenderSig) return; // skip re-render to preserve animations
    arena.innerHTML = active.map(([k, m]) => matchCardHTML(k, m, my)).join('');
    lastRenderSig = sig;

    // Wire buy buttons
    arena.querySelectorAll('[data-match-card]').forEach(card => {
      const key = card.dataset.matchCard;
      card.querySelectorAll('[data-buy]').forEach(btn => {
        btn.addEventListener('click', () => openBuyModal(key, btn.dataset.buy));
      });
    });
  };

  /* ─── Leaderboard ─── */
  const renderLeaderboard = (data) => {
    const list = $('[data-leaderboard]');
    if (!list) return;
    const top = data?.top || [];
    if (top.length === 0) {
      list.innerHTML = '<li class="lb-empty">Пока никто не купил NFT</li>';
      return;
    }
    const me = state.buyer?.nickname;
    list.innerHTML = top.map((b, i) => `
      <li class="${b.nickname === me ? 'is-me' : ''}">
        <span class="lb-rank">${String(i + 1).padStart(2, '0')}</span>
        <span class="lb-name">${esc(b.nickname)}</span>
        <span class="lb-nft">${fmt(b.nft_count)} NFT</span>
        <span class="lb-ton">${fmt(b.ton_spent)} TON</span>
      </li>
    `).join('');
  };

  /* ─── Buy modal ─── */
  const openBuyModal = (match_key, team_side) => {
    const m = state.matches[match_key];
    if (!m) return;
    const team_name = (team_side === 'A' ? m.teamA?.name : m.teamB?.name) || 'TBD';

    state.pendingPurchase = { match_key, team_side, team_name };

    $('[data-modal-stage]').textContent = STAGES[match_key] || match_key.toUpperCase();
    $('[data-modal-team]').textContent  = team_name;
    // Show the local-mode warning unless wallet is connected (always for now)
    $('[data-modal-warn]').classList.toggle('is-hidden', false);
    $('[data-modal]').classList.add('is-open');
    $('[data-modal]').setAttribute('aria-hidden', 'false');
  };

  const closeBuyModal = () => {
    $('[data-modal]').classList.remove('is-open');
    $('[data-modal]').setAttribute('aria-hidden', 'true');
    state.pendingPurchase = null;
  };

  const confirmPurchase = async () => {
    if (!state.pendingPurchase) return;
    const { match_key, team_side, team_name } = state.pendingPurchase;
    const btn = $('[data-modal-confirm]');
    btn.disabled = true;
    btn.textContent = 'Обработка…';
    try {
      // Real TON Connect plug-in point: would prepare + send tx, get tx_hash, then call buy with tx_hash
      const data = await api.buy(match_key, team_side, null, null);
      // Refresh local state from server response
      renderBuyer(data.buyer);
      // Refresh tournament + leaderboard
      await refreshTournament();
      await refreshLeaderboard();
      showToast(`+1 NFT за ${team_name} · 20 TON`);
      closeBuyModal();
    } catch (err) {
      showToast(`Ошибка: ${err.message}`, true);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Подтвердить покупку';
    }
  };

  /* ─── Refresh loops ─── */
  const refreshTournament = async () => {
    try {
      const data = await api.tournament();
      renderMatches(data);
    } catch (_) {}
  };
  const refreshLeaderboard = async () => {
    try { renderLeaderboard(await api.leaderboard()); } catch (_) {}
  };
  const refreshMe = async () => {
    try {
      const me = await api.me();
      if (me) renderBuyer(me);
    } catch (_) {}
  };

  /* ─── TON Connect placeholder ─── */
  const setupWallet = () => {
    const btn = $('[data-wallet]');
    const label = $('[data-wallet-label]');
    if (!btn) return;
    btn.addEventListener('click', () => {
      // Real TON Connect goes here. For now, just toggle a "fake" connected state
      // so the UI flow is testable end-to-end before treasury address is configured.
      const isOn = btn.classList.toggle('is-connected');
      if (isOn) {
        label.textContent = 'EQA…dev (mock)';
        showToast('Mock-кошелёк подключён · TON Connect добавим позже');
      } else {
        label.textContent = 'Подключить кошелёк';
        showToast('Кошелёк отключён');
      }
    });
  };

  /* ─── Mobile nav (shared) ─── */
  const setupMobileNav = () => {
    const navToggle = $('[data-nav-toggle]');
    const mobileNav = $('[data-mobile-nav]');
    if (!navToggle || !mobileNav) return;
    const setOpen = (open) => {
      navToggle.setAttribute('aria-expanded', String(open));
      mobileNav.classList.toggle('is-open', open);
      mobileNav.setAttribute('aria-hidden', String(!open));
      document.body.classList.toggle('nav-open', open);
    };
    navToggle.addEventListener('click', () => setOpen(navToggle.getAttribute('aria-expanded') !== 'true'));
    mobileNav.querySelectorAll('[data-mlink]').forEach(a => a.addEventListener('click', () => setOpen(false)));
  };

  /* ─── Boot ─── */
  const boot = async () => {
    setupMobileNav();
    setupWallet();

    // Modal wiring
    $('[data-modal-close]')?.addEventListener('click', closeBuyModal);
    $('[data-modal-cancel]')?.addEventListener('click', closeBuyModal);
    $('[data-modal-confirm]')?.addEventListener('click', confirmPurchase);
    $('[data-modal]')?.addEventListener('click', (e) => {
      if (e.target === $('[data-modal]')) closeBuyModal();
    });

    // Rename
    $('[data-rename]')?.addEventListener('click', async () => {
      const v = prompt('Новый никнейм (до 24 символов):', state.buyer?.nickname || '');
      if (!v) return;
      try {
        const b = await api.init(v.trim().slice(0, 24));
        renderBuyer(b);
        showToast('Никнейм обновлён');
      } catch { showToast('Не удалось переименовать', true); }
    });

    // Initialize buyer session
    let buyer;
    try { buyer = await api.me(); } catch (_) { buyer = null; }
    if (!buyer) {
      try { buyer = await api.init(); }
      catch (_) { showToast('Не удалось подключиться к серверу', true); return; }
    }
    renderBuyer(buyer);

    // Initial data load
    await refreshTournament();
    await refreshLeaderboard();

    // Periodic refresh (matches change as other people buy NFTs)
    setInterval(refreshTournament, 6000);
    setInterval(refreshLeaderboard, 8000);
  };

  boot();
})();
