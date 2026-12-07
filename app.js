// LootRush Games. Every game lives in games.json; add an entry there to list a new one.

// ---------- Settings to fill in ----------
// Ads live only on the website, in rails outside the game frame. Games themselves carry no ads.
const CFG = {
  PRICE: '$2.99',      // one-time "remove ads" price
  PAY_URL: 'https://buy.stripe.com/test_aFa6oI1fY8Ko8pc4SN2oE00', // Stripe Payment Link (TEST mode). Swap for the live link before taking real money. Redirects to /?adfree=paid
  ADSENSE_CLIENT: 'ca-pub-9454209807465336', // loader script is in each page's <head>
  ADSENSE_SLOTS: { left: '3473154108', right: '5566186164', banner: '5813598174' }, // ad unit ids: 160x600 side rails, responsive banner under the game
};

(async () => {
  const $ = (id) => document.getElementById(id);
  $('yr').textContent = new Date().getFullYear();
  const top = $('top');
  addEventListener('scroll', () => top.classList.toggle('scrolled', scrollY > 8), { passive: true });

  // ---------- Side-rail ads and the ad-free purchase ----------
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const params = new URLSearchParams(location.search);
  if (params.get('adfree') === 'paid') {
    // Back from Stripe checkout. On a static site this flag is not checked by a server.
    store.set('lr:adfree', '1');
    params.delete('adfree'); params.delete('session_id');
    history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : ''));
  }
  const adFree = store.get('lr:adfree') === '1';
  document.body.classList.toggle('adfree', adFree);

  if (!adFree) {
    document.querySelectorAll('.ad-rail, .ad-banner').forEach((rail) => {
      const slot = CFG.ADSENSE_SLOTS[rail.dataset.side];
      const banner = rail.dataset.side === 'banner';
      if (CFG.ADSENSE_CLIENT && slot) {
        rail.innerHTML = `<ins class="adsbygoogle" style="display:block;${banner ? 'width:100%;height:100%' : 'width:160px;height:600px'}" data-ad-client="${CFG.ADSENSE_CLIENT}" data-ad-slot="${slot}"${banner ? ' data-full-width-responsive="true"' : ''}></ins>`;
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } else {
        rail.innerHTML = `<div class="ad-slot"><span>Advertisement</span>${banner ? '' : '<small>160 × 600</small>'}</div>`;
      }
    });
    if (CFG.ADSENSE_CLIENT && !document.querySelector('script[src*="adsbygoogle.js"]')) {
      const s = document.createElement('script');
      s.async = true; s.crossOrigin = 'anonymous';
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CFG.ADSENSE_CLIENT)}`;
      document.head.append(s);
    }
  }


  let games = [];
  try { games = await (await fetch('games.json', { cache: 'no-cache' })).json(); }
  catch { games = []; }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isNew = (g) => g.added && Date.now() - new Date(g.added).getTime() < 30 * 864e5;
  const link = (g) => `play.html?g=${encodeURIComponent(g.slug)}`;
  const byNewest = (a, b) => String(b.added).localeCompare(String(a.added));
  const chevron = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

  const card = (g) => `
    <a class="card" href="${link(g)}">
      <div class="thumb">
        <img src="${esc(g.scene || g.box)}" alt="" width="640" height="400" loading="lazy">
        <div class="badges">${isNew(g) ? '<span class="badge new">New</span>' : ''}${g.daily ? '<span class="badge">Daily</span>' : ''}${g.url ? '' : '<span class="badge">Coming soon</span>'}</div>
      </div>
      <div class="meta">
        <img src="${esc(g.cover)}" alt="" width="36" height="36">
        <div><b>${esc(g.title)}</b><span>${esc(g.tagline)}</span></div>
      </div>
    </a>`;
  const workshop = `
    <div class="workshop">
      <img src="assets/logo-mark.png" alt="" width="42" height="44">
      <b>More on the way</b>
      <span>We're building the next one now.</span>
    </div>`;

  // ---------- Play page ----------
  if ($('stage')) {
    const q = new URLSearchParams(location.search);
    const g = games.find((x) => x.slug === (q.get('g') || q.get('focus')));
    if (!g) { location.replace('./'); return; }
    // Focus view ("Open in a new tab"): just the game, filling the window, with the same ads around it.
    const focus = q.has('focus');
    document.body.classList.toggle('focus', focus);
    document.title = `${g.title} | LootRush Games`;
    $('head').innerHTML = `
      <a class="mini-home" href="./" title="LootRush Games home"><img src="assets/logo-mark.png" alt="LootRush Games home" width="31" height="32"></a>
      <img src="${esc(g.cover)}" alt="" width="56" height="56">
      <div><h1>${esc(g.title)}</h1><p>${esc(g.tagline)}</p></div>
      ${g.url ? `<div class="actions">
        <button class="btn dark" id="fs" type="button">Full screen</button>
        ${focus ? '' : `<a class="btn open-tab" href="play.html?focus=${encodeURIComponent(g.slug)}${q.get('join') ? '&join=' + encodeURIComponent(q.get('join')) : ''}" target="_blank" rel="noopener"><span><span class="hide-sm">Open in a </span>new tab</span></a>`}
      </div>` : ''}`;
    // Family room links (?join=CODE) pass straight through to the game inside the frame.
    const join = (q.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    const src = g.url && join ? `${g.url}${g.url.includes('?') ? '&' : '?'}join=${join}` : g.url;
    $('stage').innerHTML = g.url
      ? `<iframe src="${esc(src)}" title="${esc(g.title)}" allow="fullscreen; autoplay; clipboard-write; web-share" allowfullscreen></iframe>`
      : `<div class="workshop" style="height:100%;aspect-ratio:auto"><b>${esc(g.title)} isn't playable yet</b><span>Check back soon.</span></div>`;
    // Games built for portrait: on a phone held sideways, suggest turning it upright (CSS shows this only on short landscape screens).
    if (g.url && !g.landscape) {
      $('stage').insertAdjacentHTML('beforeend', `<div class="rotate" role="note"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg><b>Turn your phone upright</b><span>${esc(g.title)} plays best in portrait.</span><button class="btn" type="button">Play anyway</button></div>`);
      $('stage').querySelector('.rotate button').addEventListener('click', () => $('stage').classList.add('rotate-ok'));
    }
    // iPhone Safari can't put a page element into full screen, so there the button opens the game's full-page view instead.
    const canFs = document.fullscreenEnabled || document.webkitFullscreenEnabled;
    $('fs')?.addEventListener('click', () => {
      if (!canFs) { location.href = `play.html?focus=${encodeURIComponent(g.slug)}`; return; }
      const f = $('stage').querySelector('iframe'); (f.requestFullscreen || f.webkitRequestFullscreen).call(f);
    });

    // Size the game to exactly the space left on screen, so playing never needs a page scroll.
    // The game inside the frame then lays itself out for that size (phone, tablet or desktop).
    // Only the space above and below the game is measured here; the screen height itself comes from CSS (100dvh),
    // because in-app browsers (Instagram, TikTok…) report a wrong window height while the page is loading.
    const fit = () => {
      const tight = focus || innerWidth <= 600 || (innerHeight <= 500 && innerWidth > innerHeight);
      const above = $('stage').getBoundingClientRect().top + scrollY;
      const banner = $('banner');
      // AdSense Auto ads can drop a tall unit (e.g. 390px square) into the banner. Only make room for a slim strip;
      // anything taller sits below the game rather than squeezing the game into a small box.
      const bannerH = banner && getComputedStyle(banner).display !== 'none' ? banner.offsetHeight : 0;
      const below = (bannerH && bannerH <= 100 ? bannerH + (tight ? 0 : 10) : 0) + (tight ? 0 : 12);
      const root = document.documentElement.style;
      root.setProperty('--above', `${Math.round(above)}px`);
      root.setProperty('--below', `${Math.round(below)}px`);
    };
    fit();
    addEventListener('resize', fit);
    addEventListener('orientationchange', fit);
    addEventListener('pageshow', fit);
    addEventListener('load', fit);
    document.fonts?.ready.then(fit);
    // Re-measure whenever an ad changes size (AdSense fills, resizes or collapses it after load).
    if (window.ResizeObserver && $('banner')) new ResizeObserver(() => fit()).observe($('banner'));
    [250, 1000].forEach((ms) => setTimeout(fit, ms));
    $('more').innerHTML = games.filter((x) => x !== g).sort(byNewest).map(card).join('') + workshop;
    return;
  }

  // ---------- Home ----------
  const now = new Date();
  $('date').textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const h = now.getHours();
  $('greet').textContent = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';

  // Daily puzzles turn over at local midnight.
  const tick = () => {
    const d = new Date();
    $('clock').textContent = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const mid = new Date(d); mid.setHours(24, 0, 0, 0);
    const m = Math.ceil((mid - d) / 6e4);
    $('reset').textContent = `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
  };
  tick(); setInterval(tick, 30e3);

  const dailies = games.filter((g) => g.daily);
  $('dailies').innerHTML = dailies.map((g) => `<li><a href="${link(g)}"><img src="${esc(g.cover)}" alt="" width="26" height="26">${esc(g.title)}</a></li>`).join('');

  const newest = [...games].sort(byNewest)[0];
  if (newest) $('newest').innerHTML = `<a href="${link(newest)}">${esc(newest.title)}</a>: ${esc(newest.tagline)}`;

  // One row per section, in the order sections first appear in games.json.
  const sections = [...new Set(games.map((g) => g.section || 'More games'))];
  $('sections').innerHTML = sections.map((s) => {
    const list = games.filter((g) => (g.section || 'More games') === s);
    return `<section class="section" aria-label="${esc(s)}">
      <div class="section-head"><h2>${esc(s)}</h2></div>
      <div class="grid">${list.map(card).join('')}${list.length % 4 ? workshop : ''}</div>
    </section>`;
  }).join('');

  $('count').textContent = `${games.length} game${games.length === 1 ? '' : 's'}`;
  $('list').innerHTML = [...games].sort((a, b) => a.title.localeCompare(b.title)).map((g) => `
    <li><a href="${link(g)}"><img src="${esc(g.cover)}" alt="" width="34" height="34">
      <div><b>${esc(g.title)}</b><span>${esc(g.tagline)}</span></div>${chevron}</a></li>`).join('');
})();
