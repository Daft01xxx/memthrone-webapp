/* ============================================================
   Meme Throne · app.js — mini-app shell + animations.
   - 5 tabs (home / shop / leagues / refs / profile) toggled via bottom-nav
     with sliding indicator
   - Header: one-button RU/EN toggle, balance
     widget (pulses on +/− changes), wallet button
   - Home: arrow-navigated VS card. Vote button fires confetti
     burst + number ticker animation.
   - Shop: list shop_items, buy → +N votes to balance, sheen anim
   - Leagues: bronze/silver/gold ribbons with token grid
   - Refs: ref code, share link, invitees list, bonus counter
   - Floater Pepe parallax-follows mouse on desktop
   ============================================================ */

(() => {
  'use strict';

  /* ─── API_BASE config ─────────────────────────────────────
   * Default: same-origin (works locally with docker-compose).
   * In production (Vercel-hosted frontend) set window.MT_API_BASE
   * to the public URL of the VPS backend e.g. 'https://mt-api.devpool.online'.
   * Falls back to same-origin if not set. */
  const API_BASE = (typeof window !== 'undefined' && window.MT_API_BASE) || '';
  const BOT_START_URL = (typeof window !== 'undefined' && window.MT_BOT_URL) || 'https://t.me/memethrone_bot';

  /* ─── Real Meme Throne NFT collection on TON mainnet ─────
   * 1 NFT in this collection = 1 vote in Meme Throne.
   * Purchases happen on Getgems, then on-chain ownership is auto-detected. */
  const NFT_COLLECTION_ADDR = 'EQC95J5KQGp7LhKgEOxVj_ZXQNcDnwvk4H0QhdrsQ3YxN0L1';
  const NFT_GETGEMS_URL     = 'https://getgems.io/collection/EQC95J5KQGp7LhKgEOxVj_ZXQNcDnwvk4H0QhdrsQ3YxN0L1';

  /* ─── Shop catalog — all items link to the Getgems collection.
   * Each NFT held = 1 vote, auto-credited when wallet is connected. */
  const SHOP_FALLBACK = [
    { slug: 'nft-1',  icon: 'diamond', price_ton: 20,  votes: 1,
      name: { ru: 'Meme Throne · NFT', en: 'Meme Throne · NFT' },
      desc: { ru: 'Купи на Getgems → авто-голос придёт после подключения кошелька',
              en: 'Buy on Getgems → vote auto-credited after wallet connect' },
      purchase_url: NFT_GETGEMS_URL,
      external: true },
    { slug: 'nft-5',  icon: 'ticket', price_ton: 90,  votes: 5,
      name: { ru: 'Пак · 5 NFT',       en: '5-Pack' },
      desc: { ru: '5 NFT × Getgems = 5 голосов. Экономия 10 TON на bundle-цене.',
              en: '5 NFTs × Getgems = 5 votes. Save 10 TON vs single buys.' },
      purchase_url: NFT_GETGEMS_URL,
      external: true },
    { slug: 'nft-10', icon: 'stack', price_ton: 170, votes: 10,
      name: { ru: 'Whale · 10 NFT',    en: 'Whale · 10 NFT' },
      desc: { ru: '10 NFT × Getgems = 10 голосов. Максимальный bundle, −30 TON.',
              en: '10 NFTs × Getgems = 10 votes. Best bundle, save 30 TON.' },
      purchase_url: NFT_GETGEMS_URL,
      external: true },
  ];

  /* ─── State ─── */
  const state = {
    buyer: null,
    matches: {},
    stats: {},
    activeKeys: [],
    activeIdx: 0,
    shop: [],
    leagues: null,
    refs: null,
    profile: null,
    rewards: null,
    admin: { users: [], promos: [], sort: 'created' },
    shopTier: 1,
    tokenMeta: {},
    leagueView: 'bracket',
    leagueTier: 'gold',
    lang: (() => {
      try { return localStorage.getItem('mt_lang') || 'ru'; } catch (_) { return 'ru'; }
    })(),
    lastBalance: 0,
    apiOnline: true,
    wallet: null,        // current connected TON wallet address
    telegramUser: null,
  };

  /* ─── i18n ─── */
  const I18N = {
    ru: {
      'wallet.connect': 'Wallet',
      'home.kicker': 'Голосование идёт',
      'home.h': 'Выбери победителя',
      'home.p': 'Купи NFT в магазине → получи голоса → отдай за свой проект. Стрелки внизу листают пары.',
      'home.title': 'Один NFT решает, чей мем заберёт трон.',
      'home.copy': 'Покупка на Getgems даёт голос в турнирной сетке. Победитель матча двигается выше, а финальный чемпион запускает выкуп токена для держателей NFT.',
      'home.ledger.live': 'Активных пар',
      'home.ledger.nft': 'NFT собрано',
      'home.ledger.balance': 'Твой баланс',
      'home.flow.buy': 'Купи NFT',
      'home.flow.buy.p': '20 TON на Getgems. Коллекция проверяется backend через TON API.',
      'home.flow.claim': 'Получи голос',
      'home.flow.claim.p': '1 NFT в кошельке = 1 голос в балансе mini-app.',
      'home.flow.hold': 'Держи долю',
      'home.flow.hold.p': 'Победитель — выкуп токена, доли получают держатели NFT.',
      'home.trust.claim': 'auto-claim после покупки',
      'home.trust.getgems': 'Getgems collection',
      'home.trust.live': 'live API votes',
      'home.vote': 'ОТДАТЬ ГОЛОС',
      'home.empty': 'Сейчас активных матчей нет. Заходи позже.',
      'home.votes': 'голосов',
      'shop.kicker': 'Магазин',
      'shop.h': 'Купи NFT — получи голос',
      'shop.p': '1 NFT = 1 голос · покупка на Getgems · авто-зачисление при подключённом кошельке',
      'shop.loading': 'Загрузка магазина…',
      'shop.buy': 'Купить',
      'shop.kicker2': 'Official Meme Throne pass',
      'shop.title': 'Карта, которая превращается в голос.',
      'shop.copy': 'Покупаешь NFT на Getgems, подключаешь TON-кошелёк — backend находит NFT в коллекции и добавляет голос в баланс.',
      'shop.open-getgems': 'Открыть Getgems',
      'shop.claim-now': 'Проверить NFT',
      'shop.pass-vote': '1 NFT = 1 голос',
      'shop.status.owned': 'NFT зачтено',
      'shop.status.ready': 'Голосов готово',
      'shop.status.wallet': 'Кошелёк',
      'shop.wallet.missing': 'не подключён',
      'shop.claim.need-wallet': 'Сначала подключи TON-кошелёк',
      'shop.claim.checking': 'Проверяю NFT в коллекции…',
      'shop.claim.none': 'Новых NFT пока нет',
      'shop.claim.ok': '+{n} голосов за NFT',
      'shop.claim.unavailable': 'Проверка временно недоступна',
      'shop.getgems-hint': 'Купи на Getgems — голос придёт автоматически',
      'shop.included.vote': 'Голос в активном матче',
      'shop.included.vote.p': 'Каждый NFT добавляет один голос, который можно отдать за любую живую пару.',
      'shop.included.sync': 'Проверка on-chain',
      'shop.included.sync.p': 'Backend сверяет коллекцию через TON API. Никаких скриншотов и ручной модерации.',
      'shop.included.share': 'Доля держателя',
      'shop.included.share.p': 'Победитель запускает выкуп токена, а держатели NFT участвуют в распределении.',
      'leagues.kicker': 'Лиги',
      'leagues.h': 'Три уровня. Один трон.',
      'leagues.p': 'Чемпионы поднимаются по лигам: Bronze → Silver → Gold. Один раз победил — играешь среди равных.',
      'leagues.loading': 'Загрузка лиг…',
      'leagues.empty': 'В этой лиге пока пусто',
      'leagues.kicker2': 'Tournament map',
      'leagues.title': 'Восемь комьюнити поднимаются к одному выкупу.',
      'leagues.copy': 'Bronze отбирает четверых, Silver оставляет двоих, Gold решает чемпиона. Каждый голос двигает токен по сетке.',
      'leagues.live': 'Активных матчей',
      'leagues.pool': 'NFT в игре',
      'leagues.balance': 'Твой запас',
      'leagues.bracket-open': 'Открываю активный матч',
      'leagues.bracket-wait': 'Этот матч ещё не открыт',
      'leagues.rule.bronze': 'Bronze: 4 пары',
      'leagues.rule.bronze.p': 'Победители четвертьфиналов получают место в Silver.',
      'leagues.rule.silver': 'Silver: 2 полуфинала',
      'leagues.rule.silver.p': 'Две сильнейшие команды выходят в Gold-финал.',
      'leagues.rule.gold': 'Gold: один чемпион',
      'leagues.rule.gold.p': 'Финальный победитель запускает выкуп токена для держателей NFT.',
      'refs.kicker': 'Рефералы',
      'refs.h': 'Зови друзей — получай голоса',
      'refs.p': 'За каждого приглашённого, кто впервые купит NFT в магазине, ты получаешь +1 голос в свой баланс.',
      'refs.code-label': 'Твой реф-код',
      'refs.copy': 'Копировать',
      'refs.copy-link': 'Копировать',
      'refs.link-label': 'Ссылка для приглашения',
      'refs.share': 'Поделиться',
      'refs.invited': 'Приглашено',
      'refs.earned': 'Бонусы получено',
      'refs.list-h': 'Кто пришёл по ссылке',
      'refs.empty': 'Никого ещё. Дай ссылку другу',
      'nav.leagues': 'Лиги',
      'nav.refs': 'Рефералы',
      'nav.home': 'Главная',
      'nav.shop': 'Магазин',
      'modal.cancel': 'Отмена',
      'modal.confirm': 'Подтвердить',
      'modal.local-warn': 'Локальный режим: TON Connect не подключён. Покупка будет записана в БД без on-chain транзакции (для отладки UX).',
      'toast.bought': '+{n} голосов · −{ton} TON',
      'toast.voted':  '+1 голос → {team}',
      'toast.copied': 'Скопировано',
      'toast.no-balance': 'Нет голосов. Купи в магазине.',
      'toast.match-closed': 'Матч закрыт',
    },
    en: {
      'wallet.connect': 'Wallet',
      'home.kicker': 'Vote in progress',
      'home.h': 'Pick the winner',
      'home.p': 'Buy NFTs in shop → get votes → cast for your project. Arrows below flip the pair.',
      'home.title': 'One NFT decides which meme takes the throne.',
      'home.copy': 'A Getgems purchase gives you a tournament vote. Match winners move up the bracket; the final champion triggers token buyback for NFT holders.',
      'home.ledger.live': 'Live pairs',
      'home.ledger.nft': 'NFT collected',
      'home.ledger.balance': 'Your balance',
      'home.flow.buy': 'Buy NFT',
      'home.flow.buy.p': '20 TON on Getgems. The backend verifies the collection through TON API.',
      'home.flow.claim': 'Claim vote',
      'home.flow.claim.p': '1 NFT in wallet = 1 vote in your mini-app balance.',
      'home.flow.hold': 'Hold share',
      'home.flow.hold.p': 'Winner means token buyback; NFT holders receive their shares.',
      'home.trust.claim': 'auto-claim after purchase',
      'home.trust.getgems': 'Getgems collection',
      'home.trust.live': 'live API votes',
      'home.vote': 'CAST VOTE',
      'home.empty': 'No active matches right now. Come back later.',
      'home.votes': 'votes',
      'shop.kicker': 'Shop',
      'shop.h': 'Buy NFT — get a vote',
      'shop.p': '1 NFT = 1 vote · purchase on Getgems · auto-credited once your wallet is connected',
      'shop.loading': 'Loading shop…',
      'shop.buy': 'Buy',
      'shop.kicker2': 'Official Meme Throne pass',
      'shop.title': 'A card that turns into a vote.',
      'shop.copy': 'Buy an NFT on Getgems, connect your TON wallet — the backend finds the NFT in the collection and credits your vote.',
      'shop.open-getgems': 'Open Getgems',
      'shop.claim-now': 'Check NFT',
      'shop.pass-vote': '1 NFT = 1 vote',
      'shop.status.owned': 'NFT credited',
      'shop.status.ready': 'Votes ready',
      'shop.status.wallet': 'Wallet',
      'shop.wallet.missing': 'not connected',
      'shop.claim.need-wallet': 'Connect your TON wallet first',
      'shop.claim.checking': 'Checking collection NFTs…',
      'shop.claim.none': 'No new NFTs yet',
      'shop.claim.ok': '+{n} votes for NFT',
      'shop.claim.unavailable': 'Check is temporarily unavailable',
      'shop.getgems-hint': 'Buy on Getgems — the vote credits automatically',
      'shop.included.vote': 'Vote in a live match',
      'shop.included.vote.p': 'Each NFT adds one vote you can cast for any active pair.',
      'shop.included.sync': 'On-chain verification',
      'shop.included.sync.p': 'The backend verifies the collection through TON API. No screenshots or manual moderation.',
      'shop.included.share': 'Holder share',
      'shop.included.share.p': 'The winner triggers token buyback, and NFT holders participate in distribution.',
      'leagues.kicker': 'Leagues',
      'leagues.h': 'Three tiers. One throne.',
      'leagues.p': 'Champions move up: Bronze → Silver → Gold. Win once — play with equals from then on.',
      'leagues.loading': 'Loading leagues…',
      'leagues.empty': 'No tokens in this league yet',
      'leagues.kicker2': 'Tournament map',
      'leagues.title': 'Eight communities climb toward one buyback.',
      'leagues.copy': 'Bronze selects four, Silver leaves two, Gold decides the champion. Every vote moves a token through the bracket.',
      'leagues.live': 'Live matches',
      'leagues.pool': 'NFT in play',
      'leagues.balance': 'Your reserve',
      'leagues.bracket-open': 'Opening live match',
      'leagues.bracket-wait': 'This match is not open yet',
      'leagues.rule.bronze': 'Bronze: 4 pairs',
      'leagues.rule.bronze.p': 'Quarterfinal winners earn a Silver slot.',
      'leagues.rule.silver': 'Silver: 2 semifinals',
      'leagues.rule.silver.p': 'The two strongest communities enter the Gold final.',
      'leagues.rule.gold': 'Gold: one champion',
      'leagues.rule.gold.p': 'The final winner triggers token buyback for NFT holders.',
      'refs.kicker': 'Referrals',
      'refs.h': 'Invite friends, earn votes',
      'refs.p': 'For every invitee who buys their first NFT, you get +1 vote into your balance.',
      'refs.code-label': 'Your referral code',
      'refs.copy': 'Copy',
      'refs.copy-link': 'Copy',
      'refs.link-label': 'Invite link',
      'refs.share': 'Share',
      'refs.invited': 'Invited',
      'refs.earned': 'Bonuses earned',
      'refs.list-h': 'Who joined via your link',
      'refs.empty': 'No one yet. Share the link',
      'nav.leagues': 'Leagues',
      'nav.refs': 'Refs',
      'nav.home': 'Home',
      'nav.shop': 'Shop',
      'modal.cancel': 'Cancel',
      'modal.confirm': 'Confirm',
      'modal.local-warn': 'Local mode: TON Connect not wired. Purchases land in DB without on-chain tx (UX testing only).',
      'toast.bought': '+{n} votes · −{ton} TON',
      'toast.voted':  '+1 vote → {team}',
      'toast.copied': 'Copied',
      'toast.no-balance': 'No votes. Buy some in the shop.',
      'toast.match-closed': 'Match closed',
    },
  };

  const t = (key, vars = {}) => {
    let s = (I18N[state.lang] || I18N.ru)[key] || key;
    Object.entries(vars).forEach(([k, v]) => { s = s.replace(`{${k}}`, v); });
    return s;
  };

  const applyI18n = () => {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      const val = (I18N[state.lang] || I18N.ru)[key];
      if (val !== undefined) el.textContent = val;
    });
    document.documentElement.lang = state.lang;
    const langButton = document.querySelector('[data-lang-cycle]');
    const langCurrent = document.querySelector('[data-lang-current]');
    if (langButton && langCurrent) {
      langCurrent.textContent = state.lang.toUpperCase();
      langButton.setAttribute(
        'aria-label',
        state.lang === 'ru' ? 'Switch language to English' : 'Переключить язык на русский'
      );
    }
    document.querySelector('[data-lang-toggle]')?.classList.toggle('is-en', state.lang === 'en');
    syncVoteButtonLabels();
  };

  /* ─── Helpers ─── */
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const fmt = (n) => typeof n === 'number' ? n.toLocaleString(state.lang === 'ru' ? 'ru-RU' : 'en-US') : '—';
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const iconSvg = (id, cls = '') => `<span class="mt-svg-icon ${cls}" aria-hidden="true"><svg><use href="#${id}"/></svg></span>`;
  const voteIcon = () => iconSvg('i-vote', 'is-inline');
  const syncVoteButtonLabels = () => {
    const label = t('home.vote');
    document.querySelectorAll('[data-vs-vote]').forEach(btn => {
      btn.dataset.label = label;
      btn.setAttribute('aria-label', label);
    });
  };
  const STICKER_PATHS = {
    throne: '/assets/stickers/throne.json',
    blue: '/assets/stickers/blue.json',
    red: '/assets/stickers/red.json',
  };
  const NFT_CARD_IMAGE = '/assets/brand/memethrone-card.jpg';
  const renderStickers = () => {
    if (!window.lottie) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const compact = window.matchMedia?.('(max-width: 640px)').matches;
    document.querySelectorAll('[data-lottie]').forEach(el => {
      if (el.closest('[hidden]')) return;
      if (compact && el.dataset.lottieMobile !== '1') return;
      if (el.dataset.lottieReady === '1') return;
      const path = STICKER_PATHS[el.dataset.lottie];
      if (!path) return;
      el.dataset.lottieReady = '1';
      el.__mtLottie = window.lottie.loadAnimation({
        container: el,
        renderer: 'svg',
        loop: !reduceMotion && !compact,
        autoplay: !reduceMotion,
        path,
        rendererSettings: {
          preserveAspectRatio: 'xMidYMid meet',
          progressiveLoad: true,
        },
      });
    });
  };

  const STAGE_RU = {
    q1: 'Bronze · 1/4 · матч 1', q2: 'Bronze · 1/4 · матч 2', q3: 'Bronze · 1/4 · матч 3', q4: 'Bronze · 1/4 · матч 4',
    s1: 'Silver · полуфинал 1', s2: 'Silver · полуфинал 2', f: 'Gold · финал',
  };
  const STAGE_EN = {
    q1: 'Bronze · QF · match 1', q2: 'Bronze · QF · match 2', q3: 'Bronze · QF · match 3', q4: 'Bronze · QF · match 4',
    s1: 'Silver · semifinal 1', s2: 'Silver · semifinal 2', f: 'Gold · final',
  };
  const stageLabel = (k) => (state.lang === 'en' ? STAGE_EN : STAGE_RU)[k] || k.toUpperCase();

  /* ─── API ─── */
  const url = (p) => `${API_BASE}${p}`;

  /* Persistent buyer ID — bypasses cross-site cookie blocking on mobile
   * Safari / Telegram WebView. Sent as `Authorization: Bearer {pid}`. */
  const PID_KEY = 'mt_pid';
  const getPid = () => {
    try { return localStorage.getItem(PID_KEY) || ''; } catch (_) { return ''; }
  };
  const setPid = (pid) => {
    if (!pid) return;
    try { localStorage.setItem(PID_KEY, pid); } catch (_) {}
  };

  const buildHeaders = (extra = {}) => {
    const h = { ...extra };
    const pid = getPid();
    if (pid) h['Authorization'] = `Bearer ${pid}`;
    return h;
  };

  /* Robust fetch wrapper. Always returns a Response or throws.
   * Important rules learned from production debugging:
   *  - POST/PATCH/DELETE always carry Content-Type even with no body
   *    (Safari sometimes blocks otherwise).
   *  - Non-GET with no explicit body → send `{}` so backend pydantic
   *    validators don't 422 on missing payload.
   *  - pid is sanitized before going into Authorization header
   *    (invalid bytes throw TypeError synchronously). */
  async function mtFetch(path, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    const isWrite = method !== 'GET' && method !== 'HEAD';

    // Sanitize pid to prevent invalid header values (CR/LF/non-ascii).
    let pid = getPid();
    if (pid) pid = String(pid).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 128);

    const headers = {};
    if (pid) headers['Authorization'] = `Bearer ${pid}`;
    if (isWrite) headers['Content-Type'] = 'application/json';
    if (opts.headers) Object.assign(headers, opts.headers);

    const reqInit = { method, credentials: 'include', mode: 'cors', headers };

    if (isWrite) {
      const bodyVal = (opts.body !== undefined && opts.body !== null) ? opts.body : {};
      reqInit.body = JSON.stringify(bodyVal);
    } else if (opts.body !== undefined && opts.body !== null) {
      reqInit.body = JSON.stringify(opts.body);
    }

    try {
      const r = await fetch(url(path), reqInit);
      return r;
    } catch (e) {
      // Surface ACTUAL error details so we can debug, but show a friendly
      // toast message to the user. The full error stays in console.
      console.error('[mtFetch]', method, path, 'failed:', e?.name || 'Error', e?.message || e);
      const msg = (e && e.message) ? e.message : 'Network error';
      // Re-throw with the original message intact (Safari uses "Load failed",
      // Chrome uses "Failed to fetch") so devs can recognise it. Shorter UI.
      const wrapped = new Error(msg.length > 80 ? 'Network error' : msg);
      wrapped.cause = e;
      throw wrapped;
    }
  }

  /* Capture buyer.id (top-level OR nested under .buyer) and persist it. */
  const capture = (data) => {
    if (data && data.id && !data.guest) setPid(data.id);
    if (data && data.buyer && data.buyer.id && !data.buyer.guest) setPid(data.buyer.id);
    return data;
  };

  /* Parse JSON if Response is OK, capture buyer, return data.
   * Returns null on non-OK responses (caller decides what to do). */
  async function jsonOrNull(resp) {
    if (!resp || !resp.ok) return null;
    try { return capture(await resp.json()); }
    catch (_) { return null; }
  }

  /* Like handle() but also captures buyer from response body.
   * Throws on HTTP error with backend's `detail` message. */
  async function handleCapture(resp) {
    if (resp.ok) {
      try { return capture(await resp.json()); }
      catch (_) { return null; }
    }
    let detail = `HTTP ${resp.status}`;
    try { detail = (await resp.json()).detail || detail; } catch (_) {}
    throw new Error(detail);
  }

  const api = {
    /* Auth identity is sent two ways: cookie (when allowed) AND
     * Authorization: Bearer {pid} (always). Mobile Safari/Telegram
     * WebView strip cross-site cookies, header survives. */
    init: (body) => mtFetch('/api/play/init', { method: 'POST', body: body || {} }).then(handleCapture),
    me: () => mtFetch('/api/play/me').then(jsonOrNull),
    tournament: () => fetch(url('/api/tournament'), { mode: 'cors' }).then(r => r.json()),
    shop: () => fetch(url('/api/shop'), { mode: 'cors' }).then(r => r.json()),
    shopBuy: (slug) => mtFetch('/api/shop/buy', { method: 'POST', body: { slug, wallet: state.wallet || state.buyer?.wallet || null } }).then(handleCapture),
    claimNFT: (wallet) => mtFetch('/api/play/claim-nft', { method: 'POST', body: { wallet } }).then(handleCapture),
    vote: (match_key, team_side) => mtFetch('/api/play/vote', { method: 'POST', body: { match_key, team_side } }).then(handleCapture),
    leagues: () => fetch(url('/api/leagues'), { mode: 'cors' }).then(r => r.json()),
    refs: () => mtFetch('/api/play/refs').then(jsonOrNull),
    profile: () => mtFetch('/api/play/profile').then(jsonOrNull),
    promo: (code) => mtFetch('/api/play/promo', { method: 'POST', body: { code } }).then(handleCapture),
    rewards: () => mtFetch('/api/play/rewards').then(jsonOrNull),
    claimReward: (tier, level) => mtFetch('/api/play/rewards/claim', { method: 'POST', body: { tier, level } }).then(handleCapture),
    buyPass: () => mtFetch('/api/play/rewards/buy-pass', { method: 'POST' }).then(handleCapture),
    shopBuyInternal: (slug) => mtFetch('/api/shop/buy-internal', { method: 'POST', body: { slug } }).then(handleCapture),
    adminUsers: (sort) => mtFetch(`/api/play/admin/users?sort=${encodeURIComponent(sort || 'created')}`).then(handle),
    adminUpdateUser: (id, body) => mtFetch(`/api/play/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body }).then(handle),
    adminPromos: () => mtFetch('/api/play/admin/promos').then(handle),
    adminCreatePromo: (body) => mtFetch('/api/play/admin/promos', { method: 'POST', body }).then(handle),
    adminDeletePromo: (code) => mtFetch(`/api/play/admin/promos/${encodeURIComponent(code)}`, { method: 'DELETE' }).then(handle),
    adminTournament: (tokens) => mtFetch('/api/play/admin/tournament', { method: 'POST', body: { tokens } }).then(handle),
    tgClaim: (token, profile) => mtFetch('/api/play/tg-claim', { method: 'POST', body: { token, profile: profile || null, lang: state.lang } }).then(handleCapture),
    tgWebApp: (initData, profile, ref) => mtFetch('/api/play/tg-webapp', { method: 'POST', body: { initData, profile: profile || null, ref: ref || null, lang: state.lang } }).then(handleCapture),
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

  /* ─── Modal ─── */
  let modalOnConfirm = null;
  const openModal = ({ stage, h, p, onConfirm }) => {
    $('[data-modal-stage]').textContent = stage;
    $('[data-modal-h]').textContent = h;
    $('[data-modal-p]').textContent = p;
    modalOnConfirm = onConfirm;
    $('[data-modal]').classList.add('is-open');
    $('[data-modal]').setAttribute('aria-hidden', 'false');
  };
  const closeModal = () => {
    modalOnConfirm = null;
    $('[data-modal]').classList.remove('is-open');
    $('[data-modal]').setAttribute('aria-hidden', 'true');
  };

  /* ─── Confetti burst on vote/buy ─── */
  const confetti = (() => {
    const cv = $('[data-confetti]');
    if (!cv) return { burst: () => {} };
    const ctx = cv.getContext('2d');
    let parts = [], rafId = null;
    const resize = () => { cv.width = innerWidth; cv.height = innerHeight; };
    resize(); addEventListener('resize', resize);

    const COLORS = ['#1E88E5', '#5AB8FF', '#0A84FF', '#003F87', '#ffffff'];

    const tick = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts = parts.filter(p => p.life > 0);
      parts.forEach(p => {
        p.vx *= 0.985;
        p.vy += 0.42;            // gravity
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.spin;
        p.life -= 1;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 40));
        ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size * 1.6);
        ctx.restore();
      });
      if (parts.length > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    return {
      burst(x, y, count = 36, color = null) {
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i / count) + (Math.random() - 0.5) * 0.6;
          const speed = 6 + Math.random() * 8;
          parts.push({
            x, y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 4,
            rot: Math.random() * Math.PI,
            spin: (Math.random() - 0.5) * 0.4,
            size: 6 + Math.random() * 6,
            color: color || COLORS[(Math.random() * COLORS.length) | 0],
            life: 80 + Math.random() * 30,
          });
        }
        if (!rafId) rafId = requestAnimationFrame(tick);
      },
    };
  })();

  /* ─── Number ticker — animates element textContent from current → target ─── */
  const tickNumber = (el, target, duration = 600) => {
    if (!el) return;
    const start = Number(String(el.textContent).replace(/\D/g, '')) || 0;
    if (start === target) return;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);  // easeOutCubic
      const v = Math.round(start + (target - start) * eased);
      el.textContent = fmt(v);
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = fmt(target);
    };
    requestAnimationFrame(step);
  };

  const syncWalletButton = () => {
    const btn = $('[data-wallet]');
    const label = btn?.querySelector('.wallet-label');
    const wallet = state.wallet || state.buyer?.wallet || '';
    if (!btn || !label) return;
    btn.classList.toggle('is-connected', !!wallet);
    label.textContent = wallet ? shortAddr(wallet) : t('wallet.connect');
    if (wallet) btn.title = wallet;
    else btn.removeAttribute('title');
  };

  const updateAdminVisibility = () => {
    const isAdmin = !!(state.profile?.is_admin || state.buyer?.is_admin);
    $$('.admin-only').forEach(el => {
      el.hidden = !isAdmin;
    });
  };

  /* ─── Header / buyer state ─── */
  const renderBuyer = (b) => {
    if (!b) return;
    const prev = state.buyer?.vote_balance ?? 0;
    state.buyer = b;
    if (b.lang) {
      state.lang = b.lang;
      try { localStorage.setItem('mt_lang', state.lang); } catch (_) {}
      applyI18n();
    }
    if (b.id) {
      state.wallet = b.wallet || null;
      try {
        if (b.wallet) localStorage.setItem('mt_wallet', b.wallet);
        else localStorage.removeItem('mt_wallet');
      } catch (_) {}
    } else if (b.wallet && !state.wallet) {
      state.wallet = b.wallet;
      try { localStorage.setItem('mt_wallet', b.wallet); } catch (_) {}
    }
    const balEl = $('[data-balance]');
    const balWidget = $('[data-balance-widget]');
    if (balEl) tickNumber(balEl, b.vote_balance || 0);
    const homeBalance = $('[data-home-balance]');
    if (homeBalance) tickNumber(homeBalance, b.vote_balance || 0);
    // Pulse class indicates direction of change
    if (balWidget && (b.vote_balance ?? 0) !== prev) {
      balWidget.classList.remove('is-bumped', 'is-spent');
      void balWidget.offsetWidth;  // restart animation
      balWidget.classList.add(b.vote_balance > prev ? 'is-bumped' : 'is-spent');
      setTimeout(() => balWidget.classList.remove('is-bumped', 'is-spent'), 700);
    }
    state.lastBalance = b.vote_balance ?? 0;
    syncWalletButton();
    updateAdminVisibility();
    renderShopMeta();
    if (!$('[data-tab-content="profile"]')?.hidden) renderProfile();
    if (!$('[data-tab-content="rewards"]')?.hidden) renderRewards();
  };

  const renderShopMeta = () => {
    const wallet = state.wallet || state.buyer?.wallet || '';
    const creditedFromBuyer = Number(state.buyer?.nft_credited_count ?? NaN);
    const creditedFromLocal = wallet ? Number(localStorage.getItem(nftCreditedKey(wallet)) || 0) : 0;
    const owned = Number.isFinite(creditedFromBuyer) ? creditedFromBuyer : creditedFromLocal;
    const ready = Number(state.buyer?.vote_balance || 0);
    const ownedEl = $('[data-shop-owned]');
    const readyEl = $('[data-shop-ready]');
    const walletEl = $('[data-shop-wallet-status]');

    if (ownedEl) tickNumber(ownedEl, owned);
    if (readyEl) tickNumber(readyEl, ready);
    if (walletEl) walletEl.textContent = wallet ? shortAddr(wallet) : t('shop.wallet.missing');
  };

  /* ═══════ TAB SWITCHING ═══════ */
  /* Track which tabs have already been entered so we don't re-fire
   * page/child enter animations every visit (caused header/slider
   * re-flicker in leagues + rewards). */
  const tabsEntered = new Set();
  const switchTab = (tab) => {
    $$('[data-tab-content]').forEach(s => {
      const active = s.dataset.tabContent === tab;
      s.hidden = !active;
      s.classList.toggle('is-active', active);
      if (active) {
        // Fire enter animation only the FIRST time this tab is shown.
        if (!tabsEntered.has(tab)) {
          tabsEntered.add(tab);
          s.classList.add('is-entering');
        } else {
          s.classList.remove('is-entering');
        }
      }
    });
    $$('.bn-btn').forEach(b => b.classList.toggle('is-active', b.dataset.tab === tab));
    $('[data-bottom-nav]')?.setAttribute('data-active-tab', tab);
    if (history.replaceState) history.replaceState(null, '', `#${tab}`);
    if      (tab === 'home')    { renderHome(); }
    else if (tab === 'shop')    { loadShop(); }
    else if (tab === 'leagues') { state.leagueView = 'bracket'; loadLeagues(); }
    else if (tab === 'rewards') { loadRewards(); }
    else if (tab === 'refs')    { loadRefs(); }
    else if (tab === 'profile') { loadProfile(); }
    else if (tab === 'admin')   { loadAdmin(); }
    renderStickers();
    // Place slider indicators inside the newly-visible tab
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { try { setupAllSliders(); } catch (_) {} });
    });
    window.scrollTo(0, 0);
  };

  const setLeagueView = (view) => {
    state.leagueView = view === 'levels' ? 'levels' : 'bracket';
    $$('[data-league-view]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.leagueView === state.leagueView);
    });
    $('[data-league-view-toggle]')?.classList.toggle('is-levels', state.leagueView === 'levels');
    $$('[data-league-panel]').forEach(panel => {
      const active = panel.dataset.leaguePanel === state.leagueView;
      panel.hidden = !active;
      if (active) {
        panel.classList.remove('is-entering');
        void panel.offsetWidth;
        panel.classList.add('is-entering');
      }
    });
    if (state.leagueView === 'levels') setLeagueTier(state.leagueTier || 'gold', false);
  };

  const setLeagueTier = (tier, shouldRender = true) => {
    const next = ['gold', 'silver', 'bronze'].includes(tier) ? tier : 'gold';
    state.leagueTier = next;
    const slider = $('[data-league-tier-slider]');
    if (slider) slider.dataset.tier = next;
    $$('[data-league-tier]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.leagueTier === next);
    });
    if (shouldRender && state.leagues) renderLeagues();
  };

  /* ═══════ HOME — iOS widget VS ═══════ */

  const computeActiveKeys = () => {
    const order = ['q1','q2','q3','q4','s1','s2','f'];
    return order.filter(k => {
      const m = state.matches[k];
      return m && m.status === 'active' && m.teamA?.name && m.teamB?.name;
    });
  };

  const renderHome = () => {
    syncVoteButtonLabels();
    state.activeKeys = computeActiveKeys();
    if (state.activeIdx >= state.activeKeys.length) state.activeIdx = 0;

    $('[data-home-live-count]') && ($('[data-home-live-count]').textContent = fmt(state.activeKeys.length));
    $('[data-home-pool]') && ($('[data-home-pool]').textContent = fmt(state.stats?.nft_sold || 0));
    $('[data-home-balance]') && ($('[data-home-balance]').textContent = fmt(state.buyer?.vote_balance || 0));

    if (state.activeKeys.length === 0) {
      // Show placeholders
      const widget = $('[data-active-widget]');
      if (widget) widget.style.opacity = '0.4';
      $('[data-home-round]') && ($('[data-home-round]').textContent = state.lang === 'en' ? 'No live round' : 'Нет активного раунда');
      $('[data-vs-name-a]').textContent = '—';
      $('[data-vs-name-b]').textContent = '—';
      $('[data-vs-stage]') && ($('[data-vs-stage]').textContent = state.lang === 'en' ? 'Waiting for bracket' : 'Ожидаем сетку');
      $('[data-home-cap-left]') && ($('[data-home-cap-left]').textContent = '—');
      $('[data-home-leading]') && ($('[data-home-leading]').textContent = state.lang === 'en' ? 'No votes yet' : 'Голосов пока нет');
      $('[data-home-vote-hint]') && ($('[data-home-vote-hint]').textContent = state.lang === 'en' ? 'Buy NFT to enter' : 'Купи NFT, чтобы войти');
      $('[data-vs-icon-a]')?.setAttribute('aria-label', 'Team A');
      $('[data-vs-icon-b]')?.setAttribute('aria-label', 'Team B');
      $('[data-vs-votes-a]').textContent = '0 голосов';
      $('[data-vs-votes-b]').textContent = '0 голосов';
      $('[data-vs-progress]').textContent = '0 / 40 NFT';
      $('[data-vs-counter]').textContent = '0 / 0';
      $('.widget-team.team-a')?.classList.remove('is-winner', 'is-loser');
      $('.widget-team.team-b')?.classList.remove('is-winner', 'is-loser');
      widget?.classList.remove('is-final-burn');
      $$('[data-vs-vote]').forEach(btn => btn.disabled = true);
      $('[data-vs-prev]').disabled = true;
      $('[data-vs-next]').disabled = true;
      return;
    }
    const widget = $('[data-active-widget]');
    if (widget) widget.style.opacity = '1';

    const key = state.activeKeys[state.activeIdx];
    const m = state.matches[key];
    if (!m) return;
    $('[data-home-round]') && ($('[data-home-round]').textContent = stageLabel(key));
    $('[data-vs-stage]') && ($('[data-vs-stage]').textContent = stageLabel(key));

    const nameA = m.teamA?.name || 'TBD';
    const nameB = m.teamB?.name || 'TBD';
    $('[data-vs-name-a]').textContent = nameA;
    $('[data-vs-name-b]').textContent = nameB;
    $('[data-vs-icon-a]')?.setAttribute('aria-label', nameA);
    $('[data-vs-icon-b]')?.setAttribute('aria-label', nameB);
    setTokenArt($('[data-vs-icon-a]'), nameA, 'blue');
    setTokenArt($('[data-vs-icon-b]'), nameB, 'red');

    const va = m.teamA?.votes || 0;
    const vb = m.teamB?.votes || 0;
    const tot = va + vb;

    const votesL = state.lang === 'en' ? 'votes' : 'голосов';
    $('[data-vs-votes-a]').textContent = `${fmt(va)} ${votesL}`;
    $('[data-vs-votes-b]').textContent = `${fmt(vb)} ${votesL}`;

    const pa = tot > 0 ? Math.round((va / tot) * 100) : 50;
    const bar = $('[data-vs-bar]');
    if (bar) {
      const nextWidth = `${pa}%`;
      if (bar.dataset.width !== nextWidth) {
        bar.dataset.width = nextWidth;
        bar.classList.remove('is-filling');
        void bar.offsetWidth;
        bar.classList.add('is-filling');
      }
      bar.style.width = nextWidth;
    }

    const cap = m.nft_per_match || 40;
    const aWinner = m.teamA?.winner === true || (tot >= cap && va > vb);
    const bWinner = m.teamB?.winner === true || (tot >= cap && vb > va);
    const teamAEl = $('.widget-team.team-a');
    const teamBEl = $('.widget-team.team-b');
    teamAEl?.classList.toggle('is-winner', aWinner);
    teamBEl?.classList.toggle('is-winner', bWinner);
    teamAEl?.classList.toggle('is-loser', m.teamA?.winner === false || (tot >= cap && vb > va));
    teamBEl?.classList.toggle('is-loser', m.teamB?.winner === false || (tot >= cap && va > vb));
    widget?.classList.toggle('is-final-burn', key === 'f' && tot >= cap && (aWinner || bWinner));
    $('[data-vs-progress]').textContent = `${tot} / ${cap} NFT`;
    $('[data-vs-counter]').textContent = `${state.activeIdx + 1} / ${state.activeKeys.length}`;
    $('[data-home-cap-left]') && ($('[data-home-cap-left]').textContent = state.lang === 'en'
      ? `${Math.max(0, cap - tot)} NFT left`
      : `${Math.max(0, cap - tot)} NFT до закрытия`);
    const leader = va === vb
      ? (state.lang === 'en' ? 'Even race' : 'Ровная гонка')
      : `${va > vb ? nameA : nameB} · ${Math.round((Math.max(va, vb) / Math.max(1, tot)) * 100)}%`;
    $('[data-home-leading]') && ($('[data-home-leading]').textContent = leader);

    $('[data-vs-prev]').disabled = state.activeKeys.length <= 1;
    $('[data-vs-next]').disabled = state.activeKeys.length <= 1;

    const balance = state.buyer?.vote_balance || 0;
    const soldOut = tot >= cap;
    $$('[data-vs-vote]').forEach(btn => {
      btn.disabled = soldOut;
      btn.classList.toggle('is-locked', balance < 1 && !soldOut);
    });
    $('[data-home-vote-hint]') && ($('[data-home-vote-hint]').textContent = soldOut
      ? (state.lang === 'en' ? 'Match sold out' : 'Матч закрыт')
      : balance > 0
        ? (state.lang === 'en' ? `${balance} votes ready` : `${balance} голосов готово`)
        : (state.lang === 'en' ? 'Buy NFT to unlock voting' : 'Купи NFT, чтобы открыть голос'));
  };

  /* advance(+1 / -1) — slide vote card off-screen, swap content,
   * slide new card in from opposite side. */
  const advance = (delta) => {
    if (!state.activeKeys.length) return;
    const card = $('[data-vs-card]');
    const dir  = delta > 0 ? 'left' : 'right';   // +1 = swipe forward (card exits left)
    if (!card) {
      state.activeIdx = (state.activeIdx + delta + state.activeKeys.length) % state.activeKeys.length;
      renderHome();
      return;
    }
    card.classList.remove('vs-enter-left', 'vs-enter-right');
    card.classList.add(`vs-exit-${dir}`);
    setTimeout(() => {
      state.activeIdx = (state.activeIdx + delta + state.activeKeys.length) % state.activeKeys.length;
      renderHome();
      card.classList.remove(`vs-exit-${dir}`);
      // Enter from the opposite side
      card.classList.add(`vs-enter-${dir === 'left' ? 'right' : 'left'}`);
      setTimeout(() => card.classList.remove('vs-enter-left', 'vs-enter-right'), 280);
    }, 200);
  };

  const onVote = async (side, evt) => {
    if (!state.activeKeys.length) return;
    const key = state.activeKeys[state.activeIdx];
    if (!(await ensureServerSession())) return;
    if ((state.buyer?.vote_balance || 0) < 1) {
      if (state.wallet) {
        await claimNFTVotes(true);
        if ((state.buyer?.vote_balance || 0) > 0) return onVote(side, evt);
      }
      toast(t('toast.no-balance'), true);
      switchTab('shop');
      return;
    }
    try {
      const data = await api.vote(key, side);
      state.matches[key] = data.match;
      renderBuyer(data.buyer);

      const btn = evt?.target?.closest?.(`.widget-vote-${side.toLowerCase()}`)
                || $(`.widget-vote-${side.toLowerCase()}`);
      const rect = btn?.getBoundingClientRect();
      const x = evt?.clientX ?? (rect ? rect.left + rect.width / 2 : innerWidth / 2);
      const y = evt?.clientY ?? (rect ? rect.top + rect.height / 2 : innerHeight / 2);
      const teamColor = side === 'A' ? '#2A8FE6' : '#D24436';
      confetti.burst(x, y, 32, null);
      confetti.burst(x, y, 14, teamColor);
      $('[data-vs-card]')?.classList.add('is-vote-success');
      setTimeout(() => $('[data-vs-card]')?.classList.remove('is-vote-success'), 760);

      toast(t('toast.voted', { team: data.team_name }));

      // Detect XP level-up: new level > previous → notify
      const prevPoints = Number(state.lastPoints || 0);
      const nowPoints  = Number(data.buyer?.points || 0);
      const prevLevel  = Math.floor(prevPoints / 100) + 1;
      const nowLevel   = Math.floor(nowPoints / 100) + 1;
      state.lastPoints = nowPoints;
      if (nowLevel > prevLevel) {
        // Open the rewards tab automatically? Just toast + refresh rewards
        toast(state.lang === 'en'
          ? `Level up! Reward ${nowLevel} unlocked`
          : `Новый уровень! Награда ${nowLevel} открыта`);
        // Pre-load rewards so when user opens the tab the new level is ready
        loadRewards().catch(() => {});
      } else {
        // Refresh rewards silently to update XP bar
        if (typeof loadRewards === 'function') loadRewards().catch(() => {});
      }

      if (data.match?.status === 'done') await refreshTournament(true);
      else renderHome();
    } catch (err) {
      toast(err.message, true);
      await refreshTournament(true);
    }
  };

  /* ═══════ SHOP ═══════ */

  const loadShop = async () => {
    // Always show fallback first (instant), then upgrade if API responds
    if (!state.shop.length) state.shop = SHOP_FALLBACK;
    renderShop();
    try {
      const d = await api.shop();
      if (d?.items?.length) {
        state.shop = d.items;
        renderShop();
      }
    } catch (_) {
      // Stay with fallback
    }
  };

  const renderShop = () => {
    const grid = $('[data-shop-grid]');
    if (!grid) return;
    renderShopMeta();
    if (!state.shop.length) {
      grid.innerHTML = `<p class="empty-state">${esc(t('shop.loading'))}</p>`;
      renderShopFeatured();
      return;
    }
    const visibleItems = selectedShopItems();
    grid.dataset.shopSelectedTier = String(state.shopTier || 1);
    grid.innerHTML = visibleItems.map((it) => {
      const name = (it.name || {})[state.lang] || it.name?.ru || it.slug;
      const buyLabel = it.external
        ? (state.lang === 'en' ? 'Getgems →' : 'Getgems →')
        : esc(t('shop.buy'));
      // External (Getgems) cards render as <a target="_blank">.
      // In-app cards render as buttons that open the modal.
      if (it.external && it.purchase_url) {
        return `
          <a class="shop-card" data-shop-card="${esc(it.slug)}" data-pack-votes="${Number(it.votes || 0)}"
             href="${esc(it.purchase_url)}" target="_blank" rel="noopener noreferrer"
             data-shop-external="${esc(it.slug)}">
            <div class="sc-media">
              <img class="sc-nft-img" src="${NFT_CARD_IMAGE}" alt="Meme Throne NFT" loading="lazy" />
              <div class="nft-pip-row" aria-hidden="true">${renderNFTPips(it.votes)}</div>
              <span class="pack-count">${fmt(it.votes || 0)} NFT</span>
            </div>
            <div class="sc-meta-block">
              <h3 class="sc-name">${esc(name)}</h3>
            </div>
            <div class="sc-buy-block">
              <span class="sc-price">${fmt(it.price_ton)} <small>TON</small></span>
              <span class="sc-buy">${esc(buyLabel)}</span>
            </div>
          </a>
        `;
      }
      return `
        <article class="shop-card" data-shop-card="${esc(it.slug)}" data-pack-votes="${Number(it.votes || 0)}">
          <div class="sc-media">
            <img class="sc-nft-img" src="${NFT_CARD_IMAGE}" alt="Meme Throne NFT" loading="lazy" />
            <div class="nft-pip-row" aria-hidden="true">${renderNFTPips(it.votes)}</div>
            <span class="pack-count">${fmt(it.votes || 0)} NFT</span>
          </div>
          <div class="sc-meta-block">
            <h3 class="sc-name">${esc(name)}</h3>
          </div>
          <div class="sc-buy-block">
            <span class="sc-price">${fmt(it.price_ton)} <small>TON</small></span>
            <button class="sc-buy" data-buy="${esc(it.slug)}">${esc(t('shop.buy'))}</button>
          </div>
        </article>
      `;
    }).join('');
    renderShopFeatured();
    grid.querySelectorAll('[data-buy]').forEach(btn => {
      btn.addEventListener('click', (e) => onShopBuy(btn.dataset.buy, e));
    });
    // Track external-link clicks → kick off NFT poller immediately, then every 15s
    grid.querySelectorAll('[data-shop-external]').forEach(a => {
      a.addEventListener('click', () => {
        toast(t('shop.getgems-hint'));
        // Start watching wallet aggressively for next 5 min
        kickNFTPoller();
      });
    });
  };

  const currentShopItem = () => {
    const targetVotes = Number(state.shopTier || 1);
    return state.shop.find(it => Number(it.votes) === targetVotes)
      || SHOP_FALLBACK.find(it => Number(it.votes) === targetVotes)
      || state.shop[0]
      || SHOP_FALLBACK[0];
  };

  const selectedShopItems = () => {
    const targetVotes = Number(state.shopTier || 1);
    const items = state.shop.filter(it => Number(it.votes) === targetVotes);
    const fallback = SHOP_FALLBACK.find(it => Number(it.votes) === targetVotes);
    return items.length ? items : [fallback || currentShopItem()].filter(Boolean);
  };

  const renderNFTPips = (votes) => {
    const count = Math.max(1, Math.min(10, Number(votes || 1)));
    return Array.from({ length: count }, (_, i) => `<span style="--pip:${i}"></span>`).join('');
  };

  const renderShopFeatured = () => {
    const root = $('[data-shop-featured]');
    if (!root) return;
    $$('[data-shop-tier]').forEach(btn => {
      btn.classList.toggle('is-active', Number(btn.dataset.shopTier || 1) === Number(state.shopTier || 1));
    });
    $('[data-shop-choice-tabs]')?.setAttribute('data-tier', String(state.shopTier || 1));
    const it = currentShopItem();
    if (!it) {
      root.innerHTML = `<p class="empty-state">${esc(t('shop.loading'))}</p>`;
      return;
    }
    const name = (it.name || {})[state.lang] || it.name?.ru || it.slug;
    const desc = (it.desc || {})[state.lang] || it.desc?.ru || '';
    const buyLabel = it.external ? 'Getgems' : t('shop.buy');
    root.dataset.votes = String(it.votes || '');
    root.innerHTML = `
      <div class="choice-art" data-pack-votes="${Number(it.votes || 0)}">
        <img src="${NFT_CARD_IMAGE}" alt="Meme Throne NFT" loading="eager" decoding="async" />
        <div class="nft-pip-row" aria-hidden="true">${renderNFTPips(it.votes)}</div>
        <span class="pack-count">${fmt(it.votes || 0)} NFT</span>
      </div>
      <div class="choice-copy">
        <h2>${esc(name)}</h2>
        ${desc ? `<p>${esc(desc)}</p>` : ''}
      </div>
      <div class="choice-buy">
        <strong>${fmt(it.price_ton || 0)} <small>TON</small></strong>
        ${it.external && it.purchase_url
          ? `<a class="choice-action" href="${esc(it.purchase_url)}" target="_blank" rel="noopener noreferrer" data-shop-external="${esc(it.slug)}">${esc(buyLabel)}</a>`
          : `<button class="choice-action" type="button" data-buy="${esc(it.slug)}">${esc(buyLabel)}</button>`}
      </div>
    `;
    root.querySelector('[data-buy]')?.addEventListener('click', (e) => onShopBuy(it.slug, e));
    root.querySelector('[data-shop-external]')?.addEventListener('click', () => {
      toast(t('shop.getgems-hint'));
      kickNFTPoller();
    });
  };

  /* Bottom sheet: choose between paying from in-app TON balance or
   * opening Getgems collection to buy NFT directly. */
  const onShopBuy = (slug, evt) => {
    const it = state.shop.find(i => i.slug === slug);
    if (!it) return;
    showBuySheet(it);
  };

  const showBuySheet = (item) => {
    const sheet = $('[data-buy-sheet]');
    if (!sheet) return;
    const name = (item.name || {})[state.lang] || item.slug;
    const balance = Number(state.buyer?.ton_balance || 0);
    const price = Number(item.price_ton || 0);
    const enough = balance >= price;
    const ru = state.lang !== 'en';

    $('[data-buy-sheet-name]').textContent = name;
    $('[data-buy-sheet-price]').textContent = `${price} TON`;
    $('[data-buy-sheet-votes]').textContent = ru
      ? `+${item.votes} голос${item.votes === 1 ? '' : (item.votes < 5 ? 'а' : 'ов')}`
      : `+${item.votes} vote${item.votes === 1 ? '' : 's'}`;
    $('[data-buy-sheet-balance]').textContent = ru
      ? `Твой баланс: ${balance.toFixed(2)} TON`
      : `Your balance: ${balance.toFixed(2)} TON`;

    const payBtn = $('[data-buy-sheet-pay]');
    payBtn.disabled = !enough;
    payBtn.classList.toggle('is-disabled', !enough);
    payBtn.dataset.slug = item.slug;
    payBtn.querySelector('[data-buy-pay-label]').textContent = enough
      ? (ru ? `Оплатить · ${price} TON` : `Pay · ${price} TON`)
      : (ru ? `Не хватает ${(price - balance).toFixed(2)} TON` : `Need ${(price - balance).toFixed(2)} TON more`);

    const nftBtn = $('[data-buy-sheet-nft]');
    nftBtn.dataset.url = item.purchase_url || NFT_GETGEMS_URL;

    sheet.classList.add('is-open');
    sheet.setAttribute('aria-hidden', 'false');
  };

  const hideBuySheet = () => {
    const sheet = $('[data-buy-sheet]');
    if (!sheet) return;
    sheet.classList.remove('is-open');
    sheet.setAttribute('aria-hidden', 'true');
  };

  const onBuySheetPay = async () => {
    const slug = $('[data-buy-sheet-pay]')?.dataset.slug;
    if (!slug) return;
    const it = state.shop.find(i => i.slug === slug);
    if (!it) return;
    if (!(await ensureServerSession())) return;
    try {
      const data = await api.shopBuyInternal(slug);
      renderBuyer(data.buyer);
      confetti.burst(innerWidth / 2, innerHeight / 2 - 40, 60, '#0A84FF');
      confetti.burst(innerWidth / 2, innerHeight / 2 - 40, 24, '#0A84FF');
      toast(t('toast.bought', { n: it.votes, ton: it.price_ton }));
      hideBuySheet();
      renderHome();
      state.refs = null;
    } catch (err) {
      toast(err.message || 'Ошибка покупки', true);
    }
  };

  const onBuySheetNft = () => {
    const url = $('[data-buy-sheet-nft]')?.dataset.url;
    if (!url) return;
    window.open(url, '_blank', 'noopener');
    hideBuySheet();
  };

  /* ═══════ LEAGUES ═══════ */

  const renderLeagueSkeleton = () => {
    const bracket = $('[data-league-bracket]');
    const stack = $('[data-leagues-stack]');
    const stage = '<article class="league-stage skeleton-stage"><div class="skeleton-line is-short"></div><div class="skeleton-card"></div><div class="skeleton-card"></div></article>';
    if (bracket) bracket.innerHTML = stage.repeat(3);
    if (stack) stack.innerHTML = '<article class="league-ribbon skeleton-stage"><div class="skeleton-line"></div><div class="skeleton-card"></div></article>'.repeat(3);
  };

  const loadLeagues = async () => {
    if (!state.leagues) {
      renderLeagueSkeleton();
      try { state.leagues = await api.leagues(); }
      catch (_) { state.leagues = { leagues: { bronze: [], silver: [], gold: [] }, tokens: {} }; }
      state.tokenMeta = state.leagues.token_meta || state.tokenMeta || {};
    }
    renderLeagues();
  };

  const matchTotal = (m) => (m?.teamA?.votes || 0) + (m?.teamB?.votes || 0);
  const matchWinnerName = (m) => {
    const va = m?.teamA?.votes || 0;
    const vb = m?.teamB?.votes || 0;
    if (!m?.teamA?.name || !m?.teamB?.name || va === vb) return state.lang === 'en' ? 'Open race' : 'Ровная гонка';
    return va > vb ? m.teamA.name : m.teamB.name;
  };

  const tokenMeta = (name) => state.tokenMeta?.[name] || {};

  const destroyTokenSticker = (el) => {
    if (!el?.__mtLottie) return;
    try { el.__mtLottie.destroy(); }
    catch (_) {}
    delete el.__mtLottie;
  };

  const setTokenArt = (el, name, fallback) => {
    if (!el) return;
    const meta = tokenMeta(name);
    destroyTokenSticker(el);
    el.dataset.tokenName = name || '';
    el.dataset.tokenInitial = String(name || '?').replace(/\s+/g, '').slice(0, 2).toUpperCase() || '?';
    el.dataset.tokenLink = meta.link_url || '';
    el.removeAttribute('data-lottie');
    delete el.dataset.lottieReady;
    if (meta.logo_url) {
      if (el.dataset.logoUrl !== meta.logo_url) {
        el.innerHTML = `<img class="token-logo-img" src="${esc(meta.logo_url)}" alt="${esc(name || 'token')}" loading="lazy" />`;
        el.dataset.logoUrl = meta.logo_url;
        el.classList.add('has-logo');
      }
      el.classList.remove('has-fallback-token');
      return;
    }
    el.innerHTML = `<span class="token-fallback-mark token-fallback-${esc(fallback)}"><b>${esc(el.dataset.tokenInitial)}</b></span>`;
    el.classList.remove('has-logo');
    el.classList.add('has-fallback-token');
    delete el.dataset.logoUrl;
  };

  const tokenReaction = (target) => {
    const root = target?.closest('.widget-team-orb') || target;
    if (!root) return;
    const pop = document.createElement('span');
    pop.className = 'token-pop';
    pop.textContent = Math.random() > 0.5 ? '♥' : '+1';
    pop.style.left = `${35 + Math.random() * 30}%`;
    pop.style.setProperty('--drift', `${(Math.random() - 0.5) * 36}px`);
    root.appendChild(pop);
    setTimeout(() => pop.remove(), 880);
  };

  const renderLeagueOverview = () => {
    const live = computeActiveKeys().length;
    const pool = state.stats?.nft_sold || Object.values(state.matches || {}).reduce((sum, m) => sum + matchTotal(m), 0);
    $('[data-league-live]') && ($('[data-league-live]').textContent = fmt(live));
    $('[data-league-pool]') && ($('[data-league-pool]').textContent = fmt(pool));
    $('[data-league-balance]') && ($('[data-league-balance]').textContent = fmt(state.buyer?.vote_balance || 0));
  };

  const renderLeagueBracket = () => {
    const root = $('[data-league-bracket]');
    if (!root) return;
    const groups = [
      { id: 'bronze', label: 'Bronze', keys: ['q1', 'q2', 'q3', 'q4'], meta: state.lang === 'en' ? '4 winners to Silver' : '4 победителя в Silver' },
      { id: 'silver', label: 'Silver', keys: ['s1', 's2'], meta: state.lang === 'en' ? '2 winners to Gold' : '2 победителя в Gold' },
      { id: 'gold', label: 'Gold', keys: ['f'], meta: state.lang === 'en' ? 'Champion buyback' : 'чемпион запускает выкуп' },
    ];

    root.innerHTML = groups.map(group => `
      <article class="league-stage ls-${group.id}">
        <header class="ls-head">
          <span>${group.label}</span>
          <strong>${esc(group.meta)}</strong>
        </header>
        <div class="ls-matches">
          ${group.keys.map(key => {
            const m = state.matches?.[key];
            const active = m?.status === 'active';
            const done = m?.status === 'done';
            const nameA = m?.teamA?.name || 'TBD';
            const nameB = m?.teamB?.name || 'TBD';
            const va = m?.teamA?.votes || 0;
            const vb = m?.teamB?.votes || 0;
            const total = va + vb;
            const cap = m?.nft_per_match || 40;
            const pct = Math.min(100, Math.round((total / Math.max(1, cap)) * 100));
            const aWinner = m?.teamA?.winner === true;
            const bWinner = m?.teamB?.winner === true;
            const aLoser = m?.teamA?.winner === false;
            const bLoser = m?.teamB?.winner === false;
            return `
              <button class="ls-match ${active ? 'is-live' : ''} ${done ? 'is-done' : ''} ${key === 'f' && done ? 'is-final-burn' : ''}" type="button" data-league-match="${esc(key)}">
                <span class="ls-versus">
                  <span class="ls-team ${aWinner ? 'is-winner' : ''} ${aLoser ? 'is-loser' : ''}">${esc(nameA)}</span>
                  <i>vs</i>
                  <span class="ls-team ${bWinner ? 'is-winner' : ''} ${bLoser ? 'is-loser' : ''}">${esc(nameB)}</span>
                </span>
                <span class="ls-progress" aria-hidden="true"><span style="width:${pct}%"></span></span>
                <span class="ls-foot">
                  <b>${fmt(total)} / ${fmt(cap)} NFT</b>
                  <em>${esc(matchWinnerName(m))}</em>
                </span>
              </button>
            `;
          }).join('')}
        </div>
      </article>
    `).join('');

    root.querySelectorAll('[data-league-match]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.leagueMatch;
        const keys = computeActiveKeys();
        const idx = keys.indexOf(key);
        if (idx >= 0) {
          state.activeKeys = keys;
          state.activeIdx = idx;
          toast(t('leagues.bracket-open'));
          switchTab('home');
        } else {
          toast(t('leagues.bracket-wait'));
        }
      });
    });
  };

  const renderLeagues = () => {
    const stack = $('[data-leagues-stack]');
    if (!stack) return;
    renderLeagueOverview();
    renderLeagueBracket();
    setLeagueTier(state.leagueTier || 'gold', false);
    const selected = state.leagueTier || 'gold';
    const labels = state.lang === 'en'
      ? { gold: 'Gold League', silver: 'Silver League', bronze: 'Bronze League' }
      : { gold: 'Золотая лига', silver: 'Серебряная лига', bronze: 'Бронзовая лига' };
    const sublines = state.lang === 'en'
      ? {
          gold: 'Champion buyback',
          silver: 'Two winners enter Gold',
          bronze: 'Eight communities start here',
        }
      : {
          gold: 'Чемпион запускает выкуп',
          silver: 'Два победителя выходят в Gold',
          bronze: 'Здесь стартуют восемь токенов',
        };
    const L = selected;
      const tokens  = (state.leagues?.tokens   || {})[L] || [];
      const tokensHTML = tokens.length === 0
        ? `<p class="lr-empty">${esc(t('leagues.empty'))}</p>`
        : `<div class="lr-tokens">${
            tokens.map(name => `
              <div class="lr-token" title="${esc(name)}">
                <div class="lt-logo"></div>
                <span class="lt-name">${esc(name)}</span>
              </div>
            `).join('')
          }</div>`;
    stack.innerHTML = `
      <article class="league-ribbon league-tier-card lg-${L}">
        <header class="lr-head">
          <div>
            <h3 class="lr-name">${esc(labels[L])}</h3>
            <p class="lr-sub">${esc(sublines[L])}</p>
          </div>
          <span class="lr-medal lr-medal-${L}" aria-hidden="true">
            <img src="/assets/brand/league-${L}.svg" alt="" loading="lazy" decoding="async" />
          </span>
        </header>
        ${tokensHTML}
      </article>
    `;
    setLeagueView(state.leagueView);
  };

  /* ═══════ REFERRALS ═══════ */

  /* ─── Local ref code generator (works without backend) ────────
   * Deterministic ref code derived from a stable per-device UUID.
   * If backend reachable, the server-issued ref_code overrides this. */
  const genLocalRefCode = () => {
    let pid = '';
    try { pid = localStorage.getItem('mt_local_pid') || ''; } catch (_) {}
    if (!pid) {
      pid = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2))
        .replace(/-/g, '').slice(0, 24);
      try { localStorage.setItem('mt_local_pid', pid); } catch (_) {}
    }
    // 8-char base36 ref code from pid
    return pid.slice(0, 8).toUpperCase();
  };

  const captureRefFromURL = () => {
    const ref = new URLSearchParams(location.search).get('ref');
    if (!ref) return null;
    try {
      const existing = localStorage.getItem('mt_referred_by');
      if (!existing) {
        localStorage.setItem('mt_referred_by', ref);
        // Toast confirmation
        toast(state.lang === 'en'
          ? `Invited by ${ref} — both get +1 vote on your first NFT`
          : `Тебя пригласил ${ref} — оба получат +1 голос с первой NFT`);
      }
      return existing || ref;
    } catch (_) { return ref; }
  };

  const loadRefs = async () => {
    // Always try backend first; fall back to localStorage-only mode
    let serverRefs = null;
    const refList = $('[data-ref-list]');
    if (refList) refList.innerHTML = '<li class="empty-state skeleton-state"><span></span><span></span></li>';
    try {
      serverRefs = await api.refs();
    } catch (_) { /* offline mode */ }

    if (serverRefs) {
      state.refs = serverRefs;
    } else {
      // Local fallback — pull from localStorage
      const code = state.buyer?.ref_code || null;
      let invitees = [];
      try {
        invitees = JSON.parse(localStorage.getItem('mt_invitees') || '[]');
      } catch (_) { invitees = []; }
      const bonus = invitees.filter(i => i.bonus_paid).length;
      state.refs = {
        ref_code: code,
        invitees,
        invitee_count: invitees.length,
        bonus_votes_earned: bonus,
        bonus_per_first_purchase: 1,
        offline: true,
      };
    }
    renderRefs();
  };

  const renderRefs = () => {
    const r = state.refs;
    if (!r) return;
    $('[data-ref-code]').textContent = r.ref_code || '—';
    const link = r.ref_code ? `${BOT_START_URL}?start=${encodeURIComponent(r.ref_code)}` : BOT_START_URL;
    $('[data-ref-link]').textContent = link;
    $('[data-ref-link]').dataset.url = link;
    tickNumber($('[data-ref-count]'), r.invitee_count || 0);
    $('[data-ref-earned]').innerHTML = `${fmt(r.bonus_votes_earned || 0)} ${voteIcon()}`;

    const list = $('[data-ref-list]');
    if (!r.invitees || r.invitees.length === 0) {
      list.innerHTML = `<li class="empty-state">${esc(t('refs.empty'))}</li>`;
    } else {
      list.innerHTML = r.invitees.map(inv => `
        <li>
          <span>${esc(inv.nickname || inv.code || '—')}</span>
          <span style="font-family: var(--font-mono); font-size: 11px; color: rgba(255,255,255,0.45);">
            ${inv.joined_at ? new Date(inv.joined_at).toLocaleDateString(state.lang === 'en' ? 'en-US' : 'ru-RU') : '·'}
          </span>
        </li>
      `).join('');
    }
  };

  const getTelegramUser = () => {
    const tg = window.Telegram?.WebApp;
    if (!tg) return null;
    try {
      tg.ready?.();
      tg.expand?.();
    } catch (_) {}
    return tg.initDataUnsafe?.user || null;
  };

  const getTelegramInitData = () => {
    const tg = window.Telegram?.WebApp;
    return tg?.initData || '';
  };

  const hasServerSession = () => !!(state.buyer?.id && !state.buyer?.guest);

  const requireServerSession = () => {
    if (hasServerSession()) return true;
    toast('NOT FOUND', true);
    return false;
  };

  const ensureServerSession = async () => {
    if (hasServerSession()) return true;

    const ref = (() => {
      try { return localStorage.getItem('mt_referred_by') || null; } catch (_) { return null; }
    })();

    try {
      let buyer = null;
      if (getTelegramInitData()) buyer = await claimTelegramWebApp(ref);
      if (!buyer) buyer = await api.me();
      // If we still don't have a real server-side buyer, create one. This
      // is the path direct-browser users take on first vote — without it
      // every action surfaces as "NOT FOUND" because state.buyer.guest is
      // always true on the client.
      if (!buyer || !buyer.id || buyer.guest) {
        try { buyer = await api.init({ ref }); } catch (_) {}
      }
      if (buyer?.id && !buyer?.guest) {
        renderBuyer(buyer);
        loadProfile().catch(() => {});
        return true;
      }
    } catch (_) {
      // Fall through to the public error below. The important part is not to
      // strand Telegram users when the cookie has not been restored yet.
    }

    toast(state.lang === 'en'
      ? 'Session error — refresh the app'
      : 'Сессия не открыта — перезайди в приложение', true);
    return false;
  };

  const cleanQueryParam = (name) => {
    if (!history.replaceState) return;
    const params = new URLSearchParams(location.search);
    if (!params.has(name)) return;
    params.delete(name);
    const q = params.toString();
    history.replaceState(null, '', `${location.pathname}${q ? `?${q}` : ''}${location.hash || ''}`);
  };

  const claimTelegramAuthFromURL = async () => {
    const token = new URLSearchParams(location.search).get('tg_auth');
    if (!token) return null;
    try {
      const buyer = await api.tgClaim(token, getTelegramUser());
      if (buyer?.telegram_id) {
        state.telegramUser = {
          id: buyer.telegram_id,
          username: buyer.telegram_username || '',
          first_name: buyer.telegram_first_name || buyer.nickname || '',
          photo_url: buyer.telegram_photo_url || '',
        };
      }
      state.profile = null;
      cleanQueryParam('tg_auth');
      return buyer;
    } catch (err) {
      cleanQueryParam('tg_auth');
      toast(err.message || 'Telegram auth failed', true);
      return null;
    }
  };

  const claimTelegramWebApp = async (ref) => {
    const initData = getTelegramInitData();
    if (!initData) return null;
    try {
      const buyer = await api.tgWebApp(initData, getTelegramUser(), ref);
      if (buyer?.telegram_id) {
        state.telegramUser = {
          id: buyer.telegram_id,
          username: buyer.telegram_username || '',
          first_name: buyer.telegram_first_name || buyer.nickname || '',
          photo_url: buyer.telegram_photo_url || '',
        };
      }
      state.profile = null;
      return buyer;
    } catch (err) {
      toast(err.message || 'Telegram auth failed', true);
      return null;
    }
  };

  const initials = (name) => String(name || 'MT')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase();

  const renderProfile = () => {
    const data = state.profile || {};
    const telegram = data.telegram || {};
    const tgUser = state.telegramUser || {};
    const buyer = data.buyer || state.buyer || {};
    const name = telegram.first_name || tgUser.first_name || tgUser.username || buyer.nickname || 'Meme Player';
    const handle = telegram.username || tgUser.username
      ? `@${telegram.username || tgUser.username}`
      : (state.lang === 'en' ? 'Open from Telegram bot' : 'Open from Telegram bot');
    const avatar = tgUser.photo_url || telegram.photo_url || '';

    const nameEl = $('[data-profile-name]');
    const handleEl = $('[data-profile-handle]');
    const avatarEl = $('[data-profile-avatar]');
    if (nameEl) nameEl.textContent = name;
    if (handleEl) handleEl.textContent = handle;
    if (avatarEl) {
      let img = avatarEl.querySelector('[data-profile-photo]');
      if (avatar && !img) {
        img = document.createElement('img');
        img.dataset.profilePhoto = '1';
        img.alt = name;
        img.loading = 'lazy';
        img.decoding = 'async';
        img.addEventListener('error', () => {
          avatarEl.classList.remove('has-photo');
          img.removeAttribute('src');
        });
        avatarEl.prepend(img);
      }
      if (img) {
        if (avatar) {
          img.src = avatar;
          img.alt = name;
        } else {
          img.removeAttribute('src');
        }
      }
      avatarEl.style.backgroundImage = '';
      avatarEl.classList.toggle('has-photo', !!avatar);
      const fallback = $('[data-profile-initials]');
      if (fallback) fallback.textContent = initials(name);
    }
    tickNumber($('[data-profile-votes]'), Number(buyer.vote_balance || 0));
    tickNumber($('[data-profile-wins]'), Number(data.wins || 0));
    tickNumber($('[data-profile-points]'), Number(buyer.points || 0));
    const level = Math.floor(Number(buyer.points || 0) / 100) + 1;
    $('[data-profile-points]')?.closest('.profile-shell')?.style.setProperty('--profile-level', `"LVL ${level}"`);
    const tonEl = $('[data-profile-ton]');
    if (tonEl) tonEl.textContent = Number(buyer.ton_balance || 0).toLocaleString(state.lang === 'en' ? 'en-US' : 'ru-RU', { maximumFractionDigits: 2 });
    const cbRoot = $('[data-profile-cashbacks]');
    const cashbacks = data.cashbacks || [];
    if (cbRoot) {
      cbRoot.innerHTML = cashbacks.length ? cashbacks.map(cb => `
        <article class="cashback-pill">
          <strong>${esc(cb.percent)}%</strong>
          <span>${esc(cb.scope || 'purchase')}</span>
          <small>${new Date(cb.expires_at).toLocaleTimeString(state.lang === 'en' ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' })}</small>
        </article>
      `).join('') : '<p class="empty-state">No active cashbacks</p>';
    }
    updateAdminVisibility();
  };

  const loadProfile = async () => {
    state.telegramUser = state.telegramUser || getTelegramUser();
    try {
      const data = await api.profile();
      if (data) {
        state.profile = data;
        if (data.buyer) renderBuyer(data.buyer);
      }
    } catch (_) {
      state.profile = { buyer: state.buyer, telegram: null, wins: 0, offline: true };
    }
    updateAdminVisibility();
    renderProfile();
  };

  const rewardClaimed = (tier, level) =>
    (state.rewards?.claimed || []).some(r => r.tier === tier && Number(r.level) === Number(level));

  const renderRewards = () => {
    const root = $('[data-reward-lanes]');
    if (!root) return;
    const premium = !!(state.rewards?.buyer?.premium_pass || state.buyer?.premium_pass);
    const rewardBuyer = state.rewards?.buyer || state.buyer || {};
    const points = Number(rewardBuyer.points || 0);
    const userLevel = Math.floor(points / 100) + 1;
    const head = $('.rewards-head');
    if (head) {
      let pill = head.querySelector('[data-reward-points]');
      if (!pill) {
        pill = document.createElement('p');
        pill.className = 'reward-points-pill';
        pill.dataset.rewardPoints = '1';
        head.appendChild(pill);
      }
      pill.textContent = `${fmt(points)} XP · LVL ${userLevel}`;
    }
    const levels = Array.from({ length: 30 }, (_, i) => i + 1);
    root.innerHTML = levels.map(level => {
      const freeDone = rewardClaimed('free', level);
      const passDone = rewardClaimed('pass', level);
      const freeAvailable = !freeDone && level <= userLevel;
      const passAvailable = premium && !passDone && level <= userLevel;
      const passType = ((level - 1) % 5 === 0) ? '+1' : (((level - 1) % 5 === 4) ? '10%' : 'Gift');
      const passKind = passType === '+1' ? 'vote' : (passType === '10%' ? 'cashback' : 'gift');
      const freeState = freeDone ? 'is-claimed' : (freeAvailable ? 'is-available' : 'is-unavailable');
      const passState = passDone ? 'is-claimed' : (passAvailable ? 'is-available' : 'is-unavailable');
      return `
        <article class="reward-step ${(freeDone || passDone) ? 'is-claimed' : ''} ${level <= userLevel ? 'is-reached' : ''}">
          <button class="reward-node free reward-kind-gift ${freeState}" data-reward-tier="free" data-reward-level="${level}" ${freeAvailable ? '' : 'aria-disabled="true"'}>
            <span class="reward-art reward-art-gift" aria-hidden="true">🎁</span>
            <span>Free</span><strong>${freeDone ? 'Claimed' : 'Gift'}</strong>
          </button>
          <div class="reward-index">${level}</div>
          <button class="reward-node pass reward-kind-${passKind} ${passState} ${premium ? '' : 'is-locked'}" data-reward-tier="pass" data-reward-level="${level}" ${(passAvailable || !premium) ? '' : 'aria-disabled="true"'}>
            <span class="reward-art reward-art-${passKind}" aria-hidden="true">${passKind === 'vote' ? '🎟' : (passKind === 'cashback' ? '%' : '🎁')}</span>
            <span>Pass</span><strong>${passDone ? 'Claimed' : passType}</strong>
          </button>
        </article>
      `;
    }).join('');
    root.querySelectorAll('[data-reward-tier]').forEach(btn => {
      btn.addEventListener('click', () => onRewardClick(btn.dataset.rewardTier, Number(btn.dataset.rewardLevel)));
    });
  };

  const loadRewards = async () => {
    try {
      const data = await api.rewards();
      if (data) {
        state.rewards = data;
        if (data.buyer) renderBuyer(data.buyer);
      }
    } catch (_) {
      state.rewards = { buyer: state.buyer, claimed: [] };
    }
    renderRewards();
  };

  const showPassModal = () => {
    $('[data-pass-modal]')?.classList.add('is-open');
    $('[data-pass-modal]')?.setAttribute('aria-hidden', 'false');
  };

  const hidePassModal = () => {
    $('[data-pass-modal]')?.classList.remove('is-open');
    $('[data-pass-modal]')?.setAttribute('aria-hidden', 'true');
  };

  /* Map reward kind → emoji + ru/en title for the result modal. */
  const rewardArt = (reward) => {
    const kind = reward?.kind || '';
    const text = reward?.text || '';
    const ru = state.lang !== 'en';
    if (kind === 'vote') {
      return {
        emoji: '🗳',
        kicker: ru ? '+1 голос' : '+1 vote',
        title: ru ? 'Голос на счёт' : 'Vote credited',
        sub: ru ? 'Голос уже на твоём балансе' : 'Already on your balance',
      };
    }
    if (kind === 'cashback_loss') {
      const pct = reward?.percent || 5;
      return {
        emoji: '🛡',
        kicker: ru ? `Купон ${pct}% loss-cashback` : `${pct}% loss cashback coupon`,
        title: ru ? 'Защита от поражения' : 'Loss protection',
        sub: ru ? `Получишь ${pct}% обратно если твой матч проиграет` : `Get ${pct}% back if your match loses`,
      };
    }
    if (kind === 'cashback_purchase' || kind === 'gift') {
      const pct = reward?.percent || 5;
      return {
        emoji: '🎁',
        kicker: ru ? `Купон ${pct}% на покупку` : `${pct}% purchase coupon`,
        title: ru ? `Скидка ${pct}% на следующую NFT` : `${pct}% off next NFT`,
        sub: ru ? 'Применится автоматически в магазине' : 'Auto-applied in shop',
      };
    }
    return {
      emoji: '🎁',
      kicker: ru ? 'Награда' : 'Reward',
      title: text || (ru ? 'Зачислено' : 'Credited'),
      sub: ru ? 'Уже на аккаунте' : 'Already on your account',
    };
  };

  const showRewardModal = (reward) => {
    const m = $('[data-reward-modal]'); if (!m) return;
    const art = rewardArt(reward);
    $('[data-reward-modal-emoji]').textContent = art.emoji;
    $('[data-reward-modal-kicker]').textContent = art.kicker;
    $('[data-reward-modal-title]').textContent = art.title;
    $('[data-reward-modal-sub]').textContent = art.sub;
    m.classList.add('is-open');
    m.setAttribute('aria-hidden', 'false');
    confetti?.burst?.(innerWidth / 2, innerHeight / 2 - 80, 60, '#0A84FF');
    confetti?.burst?.(innerWidth / 2, innerHeight / 2 - 80, 24, '#0A84FF');
  };
  const hideRewardModal = () => {
    const m = $('[data-reward-modal]'); if (!m) return;
    m.classList.remove('is-open');
    m.setAttribute('aria-hidden', 'true');
  };

  const onRewardClick = async (tier, level) => {
    if (!(await ensureServerSession())) return;
    if (tier === 'pass' && !(state.rewards?.buyer?.premium_pass || state.buyer?.premium_pass)) {
      showPassModal();
      return;
    }
    // Already claimed → block client-side (backend also enforces)
    if (rewardClaimed(tier, level)) {
      toast(state.lang === 'en' ? 'Already claimed' : 'Уже забрано на этом уровне', true);
      return;
    }
    const rewardBuyer = state.rewards?.buyer || state.buyer || {};
    const userLevel = Math.floor(Number(rewardBuyer.points || 0) / 100) + 1;
    if (level > userLevel) {
      toast(state.lang === 'en' ? 'Earn more XP to unlock this level' : 'Нужно больше XP для этого уровня', true);
      return;
    }
    try {
      const data = await api.claimReward(tier, level);
      if (data.buyer) renderBuyer(data.buyer);
      state.rewards = await api.rewards();
      renderRewards();
      if (data.cashbacks) state.profile = { ...(state.profile || {}), cashbacks: data.cashbacks, buyer: data.buyer };
      showRewardModal(data.reward);
    } catch (err) {
      const msg = err?.message || '';
      if (/already claimed/i.test(msg)) {
        toast(state.lang === 'en' ? 'Already claimed' : 'Уже забрано на этом уровне', true);
      } else {
        toast(msg || 'Error', true);
      }
    }
  };

  const buyPass = async () => {
    if (!(await ensureServerSession())) return;
    try {
      const data = await api.buyPass();
      if (data.buyer) renderBuyer(data.buyer);
      hidePassModal();
      await loadRewards();
      toast('MEME PASS active');
    } catch (err) {
      toast(err.message || 'Need 100 TON balance', true);
    }
  };

  const renderAdminUsers = () => {
    const root = $('[data-admin-users]');
    if (!root) return;
    const users = state.admin.users || [];
    root.innerHTML = users.length ? users.map(u => {
      const buyer = u.buyer || {};
      const tg = u.telegram || {};
      const name = tg.username ? `@${tg.username}` : (tg.first_name || buyer.nickname || buyer.id);
      return `
        <button class="admin-user-row" type="button" data-admin-user="${esc(buyer.id)}">
          <span>${esc(name)}</span>
          <small>${fmt(Number(buyer.vote_balance || 0))} votes · ${fmt(Number(buyer.points || 0))} XP · ${Number(buyer.ton_balance || 0).toFixed(2)} TON</small>
        </button>
      `;
    }).join('') : '<p class="empty-state">No users</p>';
    root.querySelectorAll('[data-admin-user]').forEach(btn => {
      btn.addEventListener('click', () => openAdminUserEditor(btn.dataset.adminUser));
    });
  };

  const renderAdminPromos = () => {
    const root = $('[data-admin-promos]');
    if (!root) return;
    const promos = state.admin.promos || [];
    root.innerHTML = promos.length ? promos.map(p => `
      <article class="admin-promo-row">
        <strong>${esc(p.code)}</strong>
        <span>${esc(p.kind)} +${esc(p.amount)} · used ${esc(p.used_count || 0)}</span>
        <button type="button" data-admin-promo-del="${esc(p.code)}">Delete</button>
      </article>
    `).join('') : '<p class="empty-state">No promos</p>';
    root.querySelectorAll('[data-admin-promo-del]').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          await api.adminDeletePromo(btn.dataset.adminPromoDel);
          await loadAdminPromos();
        } catch (err) { toast(err.message, true); }
      });
    });
  };

  const renderTournamentForm = () => {
    const form = $('[data-admin-tournament-form]');
    if (!form || form.dataset.ready === '1') return;
    form.dataset.ready = '1';
    form.innerHTML = Array.from({ length: 8 }, (_, i) => `
      <fieldset class="admin-token-field">
        <legend>Token ${i + 1}</legend>
        <input name="name-${i}" placeholder="TOKEN NAME" required />
        <input name="link-${i}" placeholder="Channel/link URL" />
        <input name="logo-${i}" placeholder="Logo URL or data:image" />
        <input name="file-${i}" type="file" accept="image/*" />
      </fieldset>
    `).join('') + '<button type="submit">Start new 8-token tournament</button>';
  };

  const fileToDataURL = (file) => new Promise((resolve, reject) => {
    if (!file || !file.size) return resolve(null);
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Logo upload failed'));
    reader.readAsDataURL(file);
  });

  const loadAdminUsers = async () => {
    const data = await api.adminUsers(state.admin.sort);
    state.admin.users = data.users || [];
    renderAdminUsers();
  };

  const loadAdminPromos = async () => {
    const data = await api.adminPromos();
    state.admin.promos = data.promos || [];
    renderAdminPromos();
  };

  const loadAdmin = async () => {
    if (!state.profile) await loadProfile();
    if (!(state.profile?.is_admin || state.buyer?.is_admin)) {
      switchTab('home');
      toast('Admin only', true);
      return;
    }
    renderTournamentForm();
    await Promise.all([
      loadAdminUsers().catch(err => toast(err.message, true)),
      loadAdminPromos().catch(err => toast(err.message, true)),
    ]);
  };

  let adminEditUserId = null;

  const closeAdminUserEditor = () => {
    adminEditUserId = null;
    $('[data-admin-edit-modal]')?.classList.remove('is-open');
    $('[data-admin-edit-modal]')?.setAttribute('aria-hidden', 'true');
  };

  const openAdminUserEditor = (id) => {
    const item = (state.admin.users || []).find(u => u.buyer?.id === id);
    if (!item) return;
    const b = item.buyer;
    adminEditUserId = id;
    const form = $('[data-admin-edit-form]');
    const title = $('[data-admin-edit-title]');
    if (!form) return;
    if (title) title.textContent = item.telegram?.username ? `@${item.telegram.username}` : (b.nickname || b.id);
    form.elements.vote_balance.value = Number(b.vote_balance || 0);
    form.elements.points.value = Number(b.points || 0);
    form.elements.ton_balance.value = Number(b.ton_balance || 0);
    form.elements.premium_pass.checked = !!b.premium_pass;
    $('[data-admin-edit-modal]')?.classList.add('is-open');
    $('[data-admin-edit-modal]')?.setAttribute('aria-hidden', 'false');
  };

  const copiedButtonFeedback = (btn) => {
    if (!btn) return;
    const label = Array.from(btn.querySelectorAll('span')).find(el => !el.classList.contains('bs-icon'));
    const previous = label?.textContent || '';
    btn.classList.add('is-copied');
    if (label) label.textContent = state.lang === 'en' ? 'Copied' : 'Скопировано';
    window.setTimeout(() => {
      btn.classList.remove('is-copied');
      if (label && previous) label.textContent = previous;
    }, 1500);
  };

  const copyText = async (txt, trigger) => {
    try {
      await navigator.clipboard.writeText(txt);
      toast(t('toast.copied'));
      copiedButtonFeedback(trigger);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try {
        document.execCommand('copy');
        toast(t('toast.copied'));
        copiedButtonFeedback(trigger);
      }
      finally { ta.remove(); }
    }
  };

  /* ═══════ Refresh loop ═══════ */
  const refreshTournament = async (silent = false) => {
    try {
      const data = await api.tournament();
      state.matches = data.matches || {};
      state.stats = data.stats || {};
      state.tokenMeta = data.tokens || state.tokenMeta || {};
      if (!$('[data-tab-content="home"]').hidden) renderHome();
      if (!$('[data-tab-content="leagues"]').hidden) renderLeagues();
    } catch (_) { if (!silent) toast('Сервер недоступен', true); }
  };

  /* ═══════ Mouse parallax — DISABLED for perf (was constant rAF) ═══════ */
  const setupParallax = () => { /* removed: caused jank on mid-range devices */ };

  /* ═══════ Touch swipe for VS card ═══════ */
  const setupSwipe = () => {
    const card = $('[data-vs-card]');
    if (!card) return;
    let startX = 0, startY = 0, deltaX = 0, isSwiping = false;
    const SWIPE_THRESHOLD = 50;
    card.addEventListener('touchstart', (e) => {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      isSwiping = true;
    }, { passive: true });
    card.addEventListener('touchmove', (e) => {
      if (!isSwiping) return;
      deltaX = e.touches[0].clientX - startX;
      const deltaY = Math.abs(e.touches[0].clientY - startY);
      // Only handle horizontal swipes
      if (Math.abs(deltaX) > deltaY * 1.5 && Math.abs(deltaX) < 200) {
        card.style.transform = `translateX(${deltaX * 0.6}px) rotate(${deltaX * 0.04}deg)`;
        card.style.opacity = String(1 - Math.abs(deltaX) / 400);
      }
    }, { passive: true });
    card.addEventListener('touchend', () => {
      if (!isSwiping) return;
      isSwiping = false;
      card.style.transform = '';
      card.style.opacity = '';
      if (deltaX > SWIPE_THRESHOLD) advance(-1);
      else if (deltaX < -SWIPE_THRESHOLD) advance(1);
      deltaX = 0;
    }, { passive: true });
  };

  /* ═══════ 3D tilt — DISABLED for perf (mousemove on every shop card was expensive) ═══════ */
  const setupTilt = () => { /* removed: caused jank on mid-range devices */ };

  /* Cleanup of legacy twist injection. */
  const setupTwistButtons = () => {
    document.querySelectorAll('.widget-vote-a, .widget-vote-b').forEach(el => {
      if (!el) return;
      const label = el.dataset.label || el.textContent.trim() || 'Голосовать';
      if (el.querySelector('.twist') || el.querySelector('.botontext')) {
        el.innerHTML = '';
        el.textContent = label;
      }
      delete el.dataset.twistReady;
    });
  };

  /* ─── Universal sliding indicator for ALL pill sliders.
   * Inserts a `.slider-indicator` element inside each slider; on
   * any active class change, recomputes target button geometry and
   * smoothly translates the indicator. Pure CSS transition handles
   * the slide animation (transform/width — compositor-only, fast). */
  const SLIDER_SELECTORS = [
    '.seg-control',
    '.league-tier-slider',
    '.league-view-toggle',
    '.shop-choice-tabs',
    '[data-shop-tabs]',
    '[data-shop-choice-tabs]',
  ];
  const ACTIVE_SELECTOR = '.is-on, .is-active, [aria-selected="true"], [data-active="true"]';

  const positionIndicator = (slider) => {
    const indicator = slider.querySelector(':scope > .slider-indicator');
    if (!indicator) return;
    const active = slider.querySelector(`:scope > ${ACTIVE_SELECTOR.split(',').map(s => s.trim()).join(', :scope > ')}`);
    if (!active) {
      indicator.style.opacity = '0';
      return;
    }
    const sRect = slider.getBoundingClientRect();
    const aRect = active.getBoundingClientRect();
    const left = aRect.left - sRect.left + slider.scrollLeft;
    indicator.style.opacity = '1';
    indicator.style.width  = `${aRect.width}px`;
    indicator.style.transform = `translateX(${left}px)`;
  };

  const setupSlider = (slider) => {
    if (!slider || slider.dataset.sliderReady === '1') return;
    slider.dataset.sliderReady = '1';
    // Insert indicator if missing
    if (!slider.querySelector(':scope > .slider-indicator')) {
      const ind = document.createElement('span');
      ind.className = 'slider-indicator';
      ind.setAttribute('aria-hidden', 'true');
      slider.insertBefore(ind, slider.firstChild);
    }
    // Place initially
    requestAnimationFrame(() => positionIndicator(slider));
    // Click → user expects movement; use click capture so it runs
    // before any rerender mutates the DOM.
    slider.addEventListener('click', (e) => {
      const btn = e.target.closest('button, [role="tab"], a');
      if (!btn || !slider.contains(btn) || btn === slider) return;
      // optimistic move (in case the active class is added asynchronously)
      const sRect = slider.getBoundingClientRect();
      const bRect = btn.getBoundingClientRect();
      const ind = slider.querySelector(':scope > .slider-indicator');
      if (ind) {
        ind.style.width = `${bRect.width}px`;
        ind.style.transform = `translateX(${bRect.left - sRect.left}px)`;
        ind.style.opacity = '1';
      }
      // re-position after potential class swap (next 2 frames)
      requestAnimationFrame(() => requestAnimationFrame(() => positionIndicator(slider)));
    });
    // MutationObserver — keep indicator in sync when state classes change
    const mo = new MutationObserver(() => {
      requestAnimationFrame(() => positionIndicator(slider));
    });
    mo.observe(slider, {
      attributes: true,
      attributeFilter: ['class', 'aria-selected', 'data-active'],
      subtree: true,
    });
    // Reposition on resize
    window.addEventListener('resize', () => positionIndicator(slider), { passive: true });
  };

  const setupAllSliders = () => {
    document.querySelectorAll(SLIDER_SELECTORS.join(', ')).forEach(setupSlider);
    // Reposition existing ones (in case content changed e.g. on tab switch)
    document.querySelectorAll(SLIDER_SELECTORS.join(', ')).forEach(s => {
      if (s.dataset.sliderReady === '1') positionIndicator(s);
    });
  };

  /* ═══════ Scroll reveals ═══════ */
  const setupReveals = () => {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          e.target.classList.add('is-revealed');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.15 });
    // Apply to lazy elements (called whenever new content renders)
    return {
      observe: (el) => io.observe(el),
      observeAll: (sel) => $$(sel).forEach(el => {
        if (!el.classList.contains('reveal')) el.classList.add('reveal');
        io.observe(el);
      }),
    };
  };
  const reveals = setupReveals();

  /* ═══════ NFT auto-claim via tonapi.io ═══════
   * When wallet is connected, periodically check on-chain ownership of NFTs
   * in the Meme Throne collection. Each newly-detected NFT awards +1 vote.
   * Locally-tracked credit count via localStorage prevents double-credit
   * (per wallet address). When backend is HTTPS-exposed, this can migrate
   * to /api/play/claim-nft for cross-device sync.
   */
  const nftCreditedKey = (wallet) => `mt_nft_credited_${wallet}`;

  // tonapi.io accepts both EQ.../UQ... and 0:hex forms. Returns NFT count.
  const fetchNFTCount = async (wallet) => {
    try {
      const url = `https://tonapi.io/v2/accounts/${encodeURIComponent(wallet)}/nfts`
                + `?collection=${encodeURIComponent(NFT_COLLECTION_ADDR)}&limit=200&indirect_ownership=false`;
      const r = await fetch(url, { mode: 'cors' });
      if (!r.ok) return -1;
      const data = await r.json();
      return Array.isArray(data.nft_items) ? data.nft_items.length : 0;
    } catch (_) { return -1; }
  };

  let lastNFTClaimAt = 0;
  const claimNFTVotes = async (manual = false) => {
    const now = Date.now();
    if (!manual && now - lastNFTClaimAt < 3500) return;
    lastNFTClaimAt = now;

    const wallet = state.wallet;
    if (!wallet) {
      renderShopMeta();
      if (manual) toast(t('shop.claim.need-wallet'), true);
      return;
    }
    if (!hasServerSession()) {
      renderShopMeta();
      const ok = manual ? await ensureServerSession() : false;
      if (!ok) return;
    }

    if (manual) toast(t('shop.claim.checking'));

    try {
      const data = await api.claimNFT(wallet);
      const credited = Number(data?.credited || 0);
      const totalOwned = Number(data?.total_owned ?? NaN);
      if (data?.buyer) renderBuyer(data.buyer);
      if (Number.isFinite(totalOwned)) {
        localStorage.setItem(nftCreditedKey(wallet), String(totalOwned));
      }
      renderShopMeta();
      if (credited > 0) {
        confetti.burst(innerWidth / 2, innerHeight / 2 - 80, 60, '#0A84FF');
        confetti.burst(innerWidth / 2, innerHeight / 2 - 80, 24, '#0A84FF');
        toast(t('shop.claim.ok', { n: credited }));
      } else if (manual) {
        toast(t('shop.claim.none'));
      }
      return;
    } catch (err) {
      if (manual) toast(err.message || t('shop.claim.unavailable'), true);
      return;
    }

    const count = await fetchNFTCount(wallet);
    if (count < 0) {
      if (manual) toast(t('shop.claim.unavailable'), true);
      return; // tonapi unreachable, retry next tick
    }
    const credited = Number(localStorage.getItem(nftCreditedKey(wallet)) || 0);
    if (count <= credited) {
      if (manual) toast(t('shop.claim.none'));
      renderShopMeta();
      return;
    }
    const delta = count - credited;
    // Award votes locally (and sync to backend if reachable)
    if (state.buyer) {
      state.buyer.vote_balance = (state.buyer.vote_balance || 0) + delta;
      renderBuyer(state.buyer);
    }
    localStorage.setItem(nftCreditedKey(wallet), String(count));
    // Visual celebration
    confetti.burst(innerWidth / 2, innerHeight / 2 - 80, 60, '#0A84FF');
    confetti.burst(innerWidth / 2, innerHeight / 2 - 80, 24, '#0A84FF');
    const noun = state.lang === 'en'
      ? (delta === 1 ? 'vote' : 'votes')
      : (delta === 1 ? 'голос' : (delta < 5 ? 'голоса' : 'голосов'));
    toast(state.lang === 'en'
      ? `+${delta} ${noun} for your NFT!`
      : `+${delta} ${noun} за NFT в коллекции!`);
    // Notify backend so it can persist (if reachable)
    api.init({ wallet, nft_count: count }).catch(() => {});
    renderShopMeta();
  };

  let nftPollerId = null;
  let nftPollerKickUntil = 0;
  const scheduleNFTClaim = (delay = 0) => {
    if (!state.wallet) return;
    setTimeout(() => claimNFTVotes(), delay);
  };
  // Slow poll: every 60s. Aggressive poll for 5min after Getgems link click.
  const startNFTPoller = () => {
    if (nftPollerId) return;
    nftPollerId = setInterval(() => {
      const aggressive = Date.now() < nftPollerKickUntil;
      const due = aggressive
        ? Math.random() < 0.6  // ~every ~16s during aggressive window
        : Math.random() < 0.05; // ~every ~3min normally
      if (due) claimNFTVotes();
    }, 10000);
    scheduleNFTClaim(250);
    scheduleNFTClaim(2500);
  };
  const stopNFTPoller = () => {
    if (nftPollerId) clearInterval(nftPollerId);
    nftPollerId = null;
  };
  const kickNFTPoller = () => {
    nftPollerKickUntil = Date.now() + 5 * 60 * 1000; // 5 min aggressive window
    [250, 2500, 8000, 16000, 30000].forEach(scheduleNFTClaim);
  };

  /* ═══════ Wallet — real TON Connect (with proper address display) ═══════ */
  let tonConnect = null;

  /* Convert raw TON address `0:hex64` → user-friendly `UQ…` (non-bounceable
   * mainnet form) using CRC-16/XMODEM + base64url. Pure JS, no deps. */
  const rawToUserFriendly = (raw, bounceable = false) => {
    try {
      if (!raw || typeof raw !== 'string' || !raw.includes(':')) return raw;
      const [wcStr, hex] = raw.split(':');
      if (!hex || hex.length !== 64) return raw;
      const wc = parseInt(wcStr, 10);
      if (Number.isNaN(wc)) return raw;
      const addr = new Uint8Array(36);
      addr[0] = bounceable ? 0x11 : 0x51;     // tag (mainnet, non-bounceable=51)
      addr[1] = wc & 0xff;
      for (let i = 0; i < 32; i++) {
        addr[2 + i] = parseInt(hex.substr(i * 2, 2), 16);
      }
      // CRC-16/XMODEM (poly 0x1021, init 0)
      let crc = 0;
      for (let i = 0; i < 34; i++) {
        crc ^= (addr[i] << 8);
        for (let j = 0; j < 8; j++) {
          crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
          crc &= 0xffff;
        }
      }
      addr[34] = (crc >> 8) & 0xff;
      addr[35] = crc & 0xff;
      // base64url encode
      let bin = '';
      for (let i = 0; i < 36; i++) bin += String.fromCharCode(addr[i]);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_');
    } catch (_) { return raw; }
  };

  /* Truncate user-friendly TON address as `UQAB…xy42`. If raw 0:hex form
   * is passed, convert it to user-friendly first. */
  const shortAddr = (raw) => {
    if (!raw) return '';
    let s = String(raw).trim();
    if (s.startsWith('0:') || s.startsWith('-1:')) {
      s = rawToUserFriendly(s, false) || s;
    }
    if (s.length > 12) return s.slice(0, 4) + '…' + s.slice(-4);
    return s;
  };

  const setupWallet = () => {
    const btn = $('[data-wallet]');
    const label = btn?.querySelector('.wallet-label');
    const dot = btn?.querySelector('.wallet-dot');
    if (!btn) return;

    // Restore last wallet from localStorage (instant UI on reload)
    try {
      const cached = localStorage.getItem('mt_wallet');
      if (cached) {
        state.wallet = cached;
        btn.classList.add('is-connected');
        if (label) label.textContent = shortAddr(cached);
        btn.title = cached;
        startNFTPoller();
      }
    } catch (_) {}

    const onConnect = (addr) => {
      state.wallet = addr;
      btn.classList.add('is-connected');
      if (label) label.textContent = shortAddr(addr);
      btn.title = addr;
      try { localStorage.setItem('mt_wallet', addr); } catch (_) {}
      api.init({ wallet: addr }).then(renderBuyer).catch(() => {});
      renderShopMeta();
      toast(state.lang === 'en' ? 'Wallet connected' : 'Кошелёк подключён');
      startNFTPoller();
    };
    const onDisconnect = () => {
      state.wallet = null;
      stopNFTPoller();
      btn.classList.remove('is-connected');
      if (label) label.textContent = t('wallet.connect');
      btn.removeAttribute('title');
      try { localStorage.removeItem('mt_wallet'); } catch (_) {}
      renderShopMeta();
    };

    // Real TON Connect flow
    if (window.TON_CONNECT_UI) {
      try {
        tonConnect = new window.TON_CONNECT_UI.TonConnectUI({
          manifestUrl: `${location.origin}/tonconnect-manifest.json`,
          buttonRootId: null,  // we render our own button
          uiPreferences: {
            theme: 'LIGHT',
            colorsSet: {
              LIGHT: {
                accent:    '#0A84FF',
                connectButton: { background: '#0A84FF', foreground: '#ffffff' },
                telegramButton: '#0088CC',
                icon: { primary: '#050505', secondary: '#666666', tertiary: '#999999', success: '#30D158', error: '#FF453A' },
                constant: { white: '#ffffff', black: '#050505' },
                background: {
                  primary:   '#ffffff',
                  secondary: '#f4f4f0',
                  segment:   '#eaeaea',
                  tint:      'rgba(10, 132, 255, 0.10)',
                  qr:        '#ffffff',
                },
                text: { primary: '#050505', secondary: '#444444' },
              },
            },
          },
        });
        tonConnect.onStatusChange((wallet) => {
          if (wallet?.account?.address) onConnect(wallet.account.address);
          else onDisconnect();
        });
        btn.addEventListener('click', () => {
          if (tonConnect.connected) {
            tonConnect.disconnect();
          } else {
            tonConnect.openModal().catch(err => {
              console.warn('TON Connect modal failed', err);
              toast('TON Connect недоступен. Откройте через Tonkeeper.', true);
            });
          }
        });
        return;
      } catch (e) {
        console.warn('TON Connect init failed, fallback to mock', e);
      }
    }

    // Fallback: demo connect (SDK not loaded)
    btn.addEventListener('click', () => {
      if (btn.classList.contains('is-connected')) {
        onDisconnect();
      } else {
        const demoAddr = 'EQAB' + Math.random().toString(36).slice(2, 10).toUpperCase() + 'demoxy42';
        onConnect(demoAddr);
        toast('Demo-кошелёк (SDK не загрузился — проверь интернет)');
      }
    });
  };

  /* ═══════ Boot ═══════ */
  const boot = async () => {
    // Bottom nav
    $$('.bn-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

    // iOS Settings rows that link to other tabs (data-go-tab)
    $$('[data-go-tab]').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.goTab)));

    $$('[data-league-view]').forEach(b => {
      b.addEventListener('click', () => setLeagueView(b.dataset.leagueView));
    });
    $$('[data-league-tier]').forEach(b => {
      b.addEventListener('click', () => setLeagueTier(b.dataset.leagueTier));
    });

    // Single language button: tap cycles RU ↔ EN.
    $('[data-lang-cycle]')?.addEventListener('click', async () => {
      state.lang = state.lang === 'ru' ? 'en' : 'ru';
      try { localStorage.setItem('mt_lang', state.lang); } catch (_) {}
      applyI18n();
      try { await api.init({ lang: state.lang }); } catch (_) {}
      renderHome();
      if (state.shop.length) renderShop();
      renderShopMeta();
      if (state.leagues) renderLeagues();
      if (state.refs) renderRefs();
      if (!$('[data-tab-content="profile"]')?.hidden) renderProfile();
    });

    // VS arrows
    $('[data-vs-prev]')?.addEventListener('click', () => advance(-1));
    $('[data-vs-next]')?.addEventListener('click', () => advance(1));
    // Vote buttons
    $$('[data-vs-vote]').forEach(b =>
      b.addEventListener('click', (e) => onVote(b.dataset.vsVote, e))
    );
    $$('.widget-team-orb').forEach(orb => {
      orb.addEventListener('click', () => {
        tokenReaction(orb);
        const lottie = orb.querySelector('[data-vs-icon-a], [data-vs-icon-b]');
        const link = lottie?.dataset.tokenLink || '';
        if (link) setTimeout(() => window.open(link, '_blank', 'noopener'), 120);
      });
    });

    // Modal
    $('[data-modal-close]')?.addEventListener('click', closeModal);
    $('[data-modal-cancel]')?.addEventListener('click', closeModal);
    $('[data-modal-confirm]')?.addEventListener('click', () => modalOnConfirm?.());
    $('[data-modal]')?.addEventListener('click', e => { if (e.target === $('[data-modal]')) closeModal(); });

    // Refs copy
    $('[data-ref-copy]')?.addEventListener('click', (e) => copyText($('[data-ref-code]').textContent, e.currentTarget));
    $('[data-ref-copy-link]')?.addEventListener('click', (e) => copyText($('[data-ref-link]').dataset.url || '', e.currentTarget));

    $('[data-promo-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = (new FormData(e.currentTarget).get('code') || '').trim();
      if (!code) return;
      try {
        if (!(await ensureServerSession())) return;
        const data = await api.promo(code);
        if (data.buyer) renderBuyer(data.buyer);
        e.currentTarget.reset();
        toast(`Promo ${data.promo.kind} +${data.promo.amount}`);
      } catch (err) { toast(err.message, true); }
    });

    $('[data-pass-close]')?.addEventListener('click', hidePassModal);
    $('[data-pass-modal]')?.addEventListener('click', e => { if (e.target === $('[data-pass-modal]')) hidePassModal(); });
    $('[data-pass-buy]')?.addEventListener('click', buyPass);

    /* Buy sheet (shop card → bottom sheet with pay/NFT options) */
    $('[data-buy-sheet-close]')?.addEventListener('click', hideBuySheet);
    $('[data-buy-sheet]')?.addEventListener('click', e => {
      if (e.target === $('[data-buy-sheet]')) hideBuySheet();
    });
    $('[data-buy-sheet-pay]')?.addEventListener('click', onBuySheetPay);
    $('[data-buy-sheet-nft]')?.addEventListener('click', onBuySheetNft);

    /* Reward result modal */
    $('[data-reward-modal-close]')?.addEventListener('click', hideRewardModal);
    $('[data-reward-modal-ok]')?.addEventListener('click', hideRewardModal);
    $('[data-reward-modal]')?.addEventListener('click', e => {
      if (e.target === $('[data-reward-modal]')) hideRewardModal();
    });

    $$('[data-admin-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('[data-admin-tab]').forEach(b => b.classList.toggle('is-active', b === btn));
        $$('[data-admin-pane]').forEach(p => p.classList.toggle('is-active', p.dataset.adminPane === btn.dataset.adminTab));
      });
    });
    $('[data-admin-user-sort]')?.addEventListener('change', async (e) => {
      state.admin.sort = e.currentTarget.value;
      await loadAdminUsers().catch(err => toast(err.message, true));
    });
    $('[data-admin-promo-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      try {
        await api.adminCreatePromo({
          code: String(fd.get('code') || '').trim(),
          kind: fd.get('kind'),
          amount: Number(fd.get('amount') || 0),
        });
        e.currentTarget.reset();
        await loadAdminPromos();
      } catch (err) { toast(err.message, true); }
    });
    $$('[data-admin-edit-close]').forEach(btn => btn.addEventListener('click', closeAdminUserEditor));
    $('[data-admin-edit-modal]')?.addEventListener('click', e => {
      if (e.target === $('[data-admin-edit-modal]')) closeAdminUserEditor();
    });
    $('[data-admin-edit-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!adminEditUserId) return;
      const fd = new FormData(e.currentTarget);
      try {
        await api.adminUpdateUser(adminEditUserId, {
          vote_balance: Number(fd.get('vote_balance') || 0),
          points: Number(fd.get('points') || 0),
          ton_balance: Number(fd.get('ton_balance') || 0),
          premium_pass: fd.get('premium_pass') === 'on',
        });
        closeAdminUserEditor();
        await loadAdminUsers();
      } catch (err) { toast(err.message, true); }
    });
    $('[data-admin-tournament-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const tokens = await Promise.all(Array.from({ length: 8 }, async (_, i) => {
        const uploaded = await fileToDataURL(fd.get(`file-${i}`));
        return {
          name: String(fd.get(`name-${i}`) || '').trim(),
          logo_url: uploaded || String(fd.get(`logo-${i}`) || '').trim() || null,
          link_url: String(fd.get(`link-${i}`) || '').trim() || null,
          league: 'bronze',
        };
      }));
      if (tokens.some(t => !t.name)) return toast('Fill all 8 token names', true);
      try {
        const data = await api.adminTournament(tokens);
        state.matches = data.matches || {};
        state.leagues = null;
        toast('Tournament started');
        switchTab('leagues');
      } catch (err) { toast(err.message, true); }
    });

    // Shop hero actions
    $('[data-shop-claim]')?.addEventListener('click', () => claimNFTVotes(true));
    $('[data-shop-external-hero]')?.addEventListener('click', () => {
      toast(t('shop.getgems-hint'));
      kickNFTPoller();
    });
    const claimNFTOnReturn = () => {
      if (!state.wallet) return;
      nftPollerKickUntil = Date.now() + 5 * 60 * 1000;
      claimNFTVotes();
    };
    window.addEventListener('focus', claimNFTOnReturn);
    window.addEventListener('pageshow', claimNFTOnReturn);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) claimNFTOnReturn();
    });
    $$('[data-shop-tier]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.shopTier = Number(btn.dataset.shopTier || 1);
        $$('[data-shop-tier]').forEach(b => b.classList.toggle('is-active', b === btn));
        $('[data-shop-choice-tabs]')?.setAttribute('data-tier', String(state.shopTier));
        renderShop();
      });
    });

    // Refs share — Telegram t.me/share endpoint
    $('[data-ref-share-tg]')?.addEventListener('click', () => {
      const url = $('[data-ref-link]').dataset.url || location.origin;
      const txt = state.lang === 'en'
        ? `Join Meme Throne — buy 1 NFT, vote for the meme champion. Bonus: I get +1 vote when you do.\n\n${url}`
        : `Заходи в Meme Throne — купи 1 NFT, проголосуй за мем-чемпиона. Бонус: я получу +1 голос когда ты купишь.\n\n${url}`;
      const tg = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(txt)}`;
      window.open(tg, '_blank', 'noopener');
    });

    // Refs share — native Web Share API (mobile)
    $('[data-ref-share-native]')?.addEventListener('click', async () => {
      const url = $('[data-ref-link]').dataset.url || location.origin;
      const title = 'Meme Throne · LEVELS';
      const text = state.lang === 'en'
        ? 'Buy 1 NFT, vote for the meme champion. We both get +1 vote.'
        : 'Купи 1 NFT, голосуй за мем-чемпиона. Оба получим +1 голос.';
      try {
        if (navigator.share) {
          await navigator.share({ title, text, url });
        } else {
          await copyText(url);
        }
      } catch (_) { /* user cancelled */ }
    });

    setupWallet();
    setupParallax();
    setupSwipe();
    setupTilt();
    setupTwistButtons();
    setupAllSliders();
    // Re-init on tab switches / DOM updates (some sliders are
    // generated by render functions). Lighter than v=89's setInterval.
    setInterval(() => { setupTwistButtons(); setupAllSliders(); }, 2500);

    // Capture ?ref= from URL into localStorage (and show toast)
    captureRefFromURL();
    state.telegramUser = getTelegramUser();

    // Restore an existing player or claim a Telegram bot token. Direct browser
    // visits stay guest-only and do not create duplicate server accounts.
    const ref = (() => {
      try { return localStorage.getItem('mt_referred_by') || null; } catch (_) { return null; }
    })();
    const savedLang = (() => {
      try { return localStorage.getItem('mt_lang') || null; } catch (_) { return null; }
    })();
    let buyer = await claimTelegramAuthFromURL();
    try {
      if (!buyer) buyer = await claimTelegramWebApp(ref);
      if (!buyer) buyer = await api.me();
      // No existing session and not Telegram WebApp — create a fresh
      // cookie-bound buyer right away so vote/claim/etc. don't fail
      // with "session error" on first interaction.
      if (!buyer || !buyer.id || buyer.guest) {
        try { buyer = await api.init({ ref, lang: savedLang || state.lang }); } catch (_) {}
      } else if (savedLang && buyer.lang !== state.lang) {
        try { buyer = await api.init({ lang: state.lang, ref }); } catch (_) {}
      }
    } catch (_) {
      // Backend offline — synthesize a local buyer so UI works
      buyer = {
        id: null,
        nickname: 'Telegram player',
        wallet: null,
        vote_balance: 0,
        ref_code: null,
        lang: state.lang,
        nft_credited_count: 0,
        offline: true,
        guest: true,
      };
    }
    if (!buyer) {
      buyer = {
        id: null,
        nickname: 'Telegram player',
        wallet: null,
        vote_balance: 0,
        ref_code: null,
        lang: state.lang,
        nft_credited_count: 0,
        offline: true,
        guest: true,
      };
    }
    renderBuyer(buyer);
    loadProfile().catch(() => {});

    await refreshTournament();

    const initialTab = (location.hash || '#home').replace('#', '');
    switchTab(['home','shop','leagues','rewards','refs','profile','admin'].includes(initialTab) ? initialTab : 'home');

    setInterval(() => refreshTournament(true), 8000);
  };

  boot();
})();

