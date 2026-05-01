/* Meme Throne · stats.js — bracket dashboard with logos.
 * Fetches /api/tournament every 12s and renders 4-column tree:
 * Bronze QF (4) → Silver SF (2) → Gold Final (1) → Champion. */
(() => {
  'use strict';

  const API_BASE = (window.MT_API_BASE || '').replace(/\/$/, '');
  const URL_TOURNAMENT = `${API_BASE}/api/tournament`;
  const NFT_PER_MATCH = 40;

  const fmt = (n) => typeof n === 'number' ? n.toLocaleString('ru-RU') : '—';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const STAGE_LABELS = {
    q1: 'Bronze · 1/4 · 1',
    q2: 'Bronze · 1/4 · 2',
    q3: 'Bronze · 1/4 · 3',
    q4: 'Bronze · 1/4 · 4',
    s1: 'Silver · 1/2 · 1',
    s2: 'Silver · 1/2 · 2',
    f:  'Gold · ФИНАЛ',
  };

  /* Take token name → emoji or first letter as fallback. */
  const teamLogo = (name, tokenMeta) => {
    if (!name) return '';
    const meta = tokenMeta?.[name] || {};
    if (meta.logo_url) {
      return `<img src="${esc(meta.logo_url)}" alt="${esc(name)}" loading="lazy" />`;
    }
    if (meta.emoji) return `<span class="b-team-emoji">${esc(meta.emoji)}</span>`;
    // Fallback: first 1-2 chars
    const initials = name.replace(/[^A-Za-zА-Яа-яЁё0-9]/g, '').slice(0, 2).toUpperCase();
    return `<span class="b-team-initials">${initials || '?'}</span>`;
  };

  const teamRow = (team, tokenMeta, opts = {}) => {
    const name = team?.name || '';
    const votes = team?.votes || 0;
    const winnerCls = team?.winner === true ? 'is-winner' : (team?.winner === false ? 'is-loser' : '');
    if (!name) {
      return `
        <div class="b-team is-pending">
          <span class="b-team-logo b-team-logo--empty">?</span>
          <span class="b-team-name is-tbd">${opts.tbdLabel || 'Ждём победителя'}</span>
          <span class="b-team-votes">—</span>
        </div>`;
    }
    return `
      <div class="b-team ${winnerCls}">
        <span class="b-team-logo">${teamLogo(name, tokenMeta)}</span>
        <span class="b-team-name">${esc(name)}</span>
        <span class="b-team-votes">${fmt(votes)}</span>
      </div>`;
  };

  const matchCard = (key, match, tokenMeta) => {
    const a = match?.teamA || {};
    const b = match?.teamB || {};
    const va = a.votes || 0;
    const vb = b.votes || 0;
    const total = va + vb;
    const status = match?.status || 'pending';
    const stateClass = key === 'f' ? 'is-final' : (status === 'active' ? 'is-active' : (status === 'done' ? 'is-done' : ''));
    const statusLabel = status === 'active' ? '● Live' : status === 'done' ? '✓ Завершён' : '○ Ждём';
    const tbd = key.startsWith('s') ? 'Победитель из 1/4' : (key === 'f' ? 'Победитель Silver' : 'TBD');
    const cap = NFT_PER_MATCH;
    return `
      <div class="b-match-meta">
        <span>${esc(STAGE_LABELS[key] || key)}</span>
        <span class="b-tag-status is-${status}">${statusLabel}</span>
      </div>
      ${teamRow(a, tokenMeta, { tbdLabel: tbd })}
      <div class="b-match-divider">VS</div>
      ${teamRow(b, tokenMeta, { tbdLabel: tbd })}
      <div class="b-progress" aria-hidden="true">
        <div class="b-progress-a" style="width: ${total > 0 ? Math.round((va / Math.max(va + vb, 1)) * 100) : 50}%"></div>
      </div>
      <div class="b-foot">
        <span>${total} / ${cap} NFT</span>
        <span>${fmt(total * 20)} TON</span>
      </div>
    `;
  };

  const setText = (selector, value) => {
    const el = document.querySelector(selector);
    if (el) el.textContent = String(value);
  };

  let lastSig = '';

  const render = (data) => {
    const matches = data?.matches || {};
    const tokens  = data?.tokens || {};
    const champion = data?.champion;
    const sig = JSON.stringify({matches, tokens, champion});
    if (sig === lastSig) return;
    lastSig = sig;

    // Render each match into its slot
    document.querySelectorAll('[data-match]').forEach(el => {
      const key = el.dataset.match;
      const m = matches[key];
      const status = m?.status || 'pending';
      el.className = 'b-match' + (key === 'f' ? ' is-final' : '') +
                     (status === 'active' ? ' is-active' : '') +
                     (status === 'done'   ? ' is-done'   : '');
      el.innerHTML = matchCard(key, m, tokens);
    });

    // Champion card
    const champCard = document.querySelector('[data-champion-card]');
    const champName = document.querySelector('[data-champion-name]');
    if (champion) {
      if (champName) champName.textContent = champion;
      if (champCard) {
        champCard.classList.add('is-revealed');
        const small = champCard.querySelector('small');
        if (small) small.textContent = 'Турнир завершён';
      }
    } else {
      if (champName) champName.textContent = '—';
      if (champCard) {
        champCard.classList.remove('is-revealed');
        const small = champCard.querySelector('small');
        if (small) small.textContent = 'Турнир в процессе';
      }
    }

    // Summary
    let activeCount = 0;
    let soldTotal = 0;
    Object.values(matches).forEach((m) => {
      if (!m) return;
      if (m.status === 'active') activeCount += 1;
      soldTotal += (m.teamA?.votes || 0) + (m.teamB?.votes || 0);
    });
    setText('[data-active]', activeCount);
    setText('[data-sold]', `${fmt(soldTotal)} / 280`);
    setText('[data-volume]', fmt(soldTotal * 20));
    setText('[data-champion]', champion || '—');
  };

  const refresh = async () => {
    try {
      const r = await fetch(URL_TOURNAMENT, { cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!r.ok) return;
      const data = await r.json();
      render(data);
    } catch (_) { /* swallow, retry next tick */ }
  };

  refresh();
  let timer = setInterval(refresh, 12000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearInterval(timer); return; }
    refresh();
    timer = setInterval(refresh, 12000);
  });
})();
