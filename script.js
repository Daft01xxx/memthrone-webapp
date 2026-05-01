/* ============================================================
   MEME THRONE — script.js
   Mobile nav toggle + tournament bracket live data sync.
   Polls /api/tournament every 12s and patches the DOM in place
   without re-rendering — so animations don't restart on update.
   ============================================================ */

(() => {
  'use strict';

  /* ─── Mobile nav drawer ─── */
  const navToggle = document.querySelector('[data-nav-toggle]');
  const mobileNav = document.querySelector('[data-mobile-nav]');
  if (navToggle && mobileNav) {
    const setOpen = (open) => {
      navToggle.setAttribute('aria-expanded', String(open));
      mobileNav.classList.toggle('is-open', open);
      mobileNav.setAttribute('aria-hidden', String(!open));
      document.body.classList.toggle('nav-open', open);
    };
    navToggle.addEventListener('click', () => {
      setOpen(navToggle.getAttribute('aria-expanded') !== 'true');
    });
    mobileNav.querySelectorAll('[data-mlink]').forEach(a => {
      a.addEventListener('click', () => setOpen(false));
    });
  }


  /* ─── Bracket data sync ─── */
  // Backend returns:
  // { matches: { q1: {teamA:{name,votes,nfts,winner}, teamB:{...}}, ..., f:{...} }, champion: 'name'|null }
  // We patch DOM in place. If API unreachable, leave placeholders.

  const API = '/api/tournament';

  const fmt = (n) => typeof n === 'number' ? n.toLocaleString('ru-RU') : '—';

  const patchTeam = (teamEl, t) => {
    if (!teamEl || !t) return;
    const nameEl  = teamEl.querySelector('.t-name');
    const votesEl = teamEl.querySelector('.t-votes');
    if (nameEl  && t.name)  nameEl.textContent  = t.name;
    if (votesEl) votesEl.textContent = (t.votes != null) ? `${fmt(t.votes)} NFT` : '—';
    teamEl.classList.toggle('is-winner', !!t.winner);
    teamEl.classList.toggle('is-loser',  t.winner === false);
  };

  const patchMatch = (matchKey, m) => {
    const el = document.querySelector(`[data-match="${matchKey}"]`);
    if (!el || !m) return;
    patchTeam(el.querySelector('.team-a'), m.teamA);
    patchTeam(el.querySelector('.team-b'), m.teamB);
  };

  const patchChampion = (name) => {
    const el = document.querySelector('.champion-name');
    if (el) el.textContent = name || '—';
  };

  const refresh = async () => {
    try {
      const r = await fetch(API, { cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!r.ok) return;
      const data = await r.json();
      Object.entries(data.matches || {}).forEach(([k, m]) => patchMatch(k, m));
      patchChampion(data.champion);
    } catch (_e) { /* offline / api missing — keep placeholders */ }
  };

  // Initial fetch + 12s polling. Pause when tab hidden.
  refresh();
  let pollTimer = setInterval(refresh, 12000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInterval(pollTimer);
    } else {
      refresh();
      pollTimer = setInterval(refresh, 12000);
    }
  });
})();
