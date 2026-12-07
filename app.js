// LootRush Games. Every game lives in games.json; add an entry there to list a new one.
(async () => {
  const $ = (id) => document.getElementById(id);
  $('yr').textContent = new Date().getFullYear();
  const top = $('top');
  addEventListener('scroll', () => top.classList.toggle('scrolled', scrollY > 8), { passive: true });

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
      <img src="assets/logo-mark.svg" alt="" width="44" height="43">
      <b>More on the way</b>
      <span>We're building the next one now.</span>
    </div>`;

  // ---------- Play page ----------
  if ($('stage')) {
    const g = games.find((x) => x.slug === new URLSearchParams(location.search).get('g'));
    if (!g) { location.replace('./'); return; }
    document.title = `${g.title} | LootRush Games`;
    $('head').innerHTML = `
      <img src="${esc(g.cover)}" alt="" width="56" height="56">
      <div><h1>${esc(g.title)}</h1><p>${esc(g.tagline)}</p></div>
      ${g.url ? `<div class="actions">
        <button class="btn dark" id="fs" type="button">Full screen</button>
        <a class="btn" href="${esc(g.url)}" target="_blank" rel="noopener">Open in a new tab</a>
      </div>` : ''}`;
    $('stage').innerHTML = g.url
      ? `<iframe src="${esc(g.url)}" title="${esc(g.title)}" allow="fullscreen; autoplay; clipboard-write" allowfullscreen></iframe>`
      : `<div class="workshop" style="height:100%;aspect-ratio:auto"><b>${esc(g.title)} isn't playable yet</b><span>Check back soon.</span></div>`;
    $('fs')?.addEventListener('click', () => { const f = $('stage').querySelector('iframe'); (f.requestFullscreen || f.webkitRequestFullscreen)?.call(f); });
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
