// LootRush Games portal. Every game lives in games.json; add an entry there to list a new one.
(async () => {
  const $ = (id) => document.getElementById(id);
  $('yr').textContent = new Date().getFullYear();

  let games = [];
  try { games = await (await fetch('games.json', { cache: 'no-cache' })).json(); }
  catch { games = []; }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAY = 864e5;
  const isNew = (g) => g.added && Date.now() - new Date(g.added).getTime() < 30 * DAY;
  const link = (g) => `play.html?g=${encodeURIComponent(g.slug)}`;

  const card = (g) => `
    <a class="card" href="${link(g)}" style="--c:${esc(g.color)}">
      ${isNew(g) ? '<span class="badge">New</span>' : ''}
      ${g.url ? '' : '<span class="badge soon">Coming soon</span>'}
      <div class="cover"><img src="${esc(g.cover)}" alt="" loading="lazy" width="96" height="96"></div>
      <div class="card-body">
        <h3>${esc(g.title)}</h3>
        <p>${esc(g.tagline)}</p>
        <div class="tags">${(g.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
      </div>
    </a>`;
  const fill = (el, list) => { el.innerHTML = list.length ? list.map(card).join('') : '<p class="empty">No games match that yet.</p>'; };
  const byNewest = (a, b) => String(b.added).localeCompare(String(a.added));

  // ---------- Play page ----------
  if ($('stage')) {
    const slug = new URLSearchParams(location.search).get('g');
    const g = games.find((x) => x.slug === slug);
    if (!g) { location.replace('./'); return; }
    document.title = `${g.title} | LootRush Games`;
    $('info').innerHTML = `
      <img src="${esc(g.cover)}" alt="">
      <div><h1>${esc(g.title)}</h1><p>${esc(g.tagline)}</p></div>
      <div class="actions">
        ${g.url ? `<button class="btn" id="fs" type="button">Full screen</button>
        <a class="btn ghost" href="${esc(g.url)}" target="_blank" rel="noopener">Open in new tab</a>` : ''}
      </div>`;
    if (g.url) {
      $('stage').innerHTML = `<iframe src="${esc(g.url)}" title="${esc(g.title)}" allow="fullscreen; autoplay; clipboard-write" allowfullscreen></iframe>`;
      $('fs').onclick = () => { const f = $('stage').querySelector('iframe'); (f.requestFullscreen || f.webkitRequestFullscreen)?.call(f); };
    } else {
      $('stage').innerHTML = `<div class="soon-box"><img src="${esc(g.cover)}" alt=""><h2>Coming soon</h2><p>${esc(g.title)} isn't playable yet. Check back soon!</p></div>`;
    }
    fill($('more'), games.filter((x) => x !== g).sort(byNewest));
    return;
  }

  // ---------- Home page ----------
  const hero = games.find((g) => g.featured) || [...games].sort(byNewest)[0];
  if (hero) {
    $('hero').innerHTML = `
      <div class="hero" style="--hero-c:${esc(hero.color)};--hero-ink:${esc(hero.ink || '#1b1464')}">
        <div>
          <div class="kicker">Featured game</div>
          <h1>${esc(hero.title)}</h1>
          <p>${esc(hero.tagline)}</p>
          <a class="btn" href="${link(hero)}">${hero.url ? 'Play now' : 'Take a look'} &rarr;</a>
        </div>
        <img class="hero-art" src="${esc(hero.cover)}" alt="${esc(hero.title)}">
      </div>`;
  }

  const fresh = games.filter(isNew).sort(byNewest);
  if (fresh.length) fill($('new'), fresh); else $('new-sec').hidden = true;

  const cats = ['All', ...new Set(games.flatMap((g) => g.tags || []))];
  let cat = 'All';
  $('chips').innerHTML = cats.map((c) => `<button class="chip" type="button" aria-pressed="${c === cat}">${esc(c)}</button>`).join('');

  const render = () => {
    const q = $('q').value.trim().toLowerCase();
    const list = games.filter((g) =>
      (cat === 'All' || (g.tags || []).includes(cat)) &&
      (!q || `${g.title} ${g.tagline} ${(g.tags || []).join(' ')}`.toLowerCase().includes(q))
    ).sort((a, b) => a.title.localeCompare(b.title));
    $('all-title').textContent = cat === 'All' ? 'All games' : `${cat} games`;
    $('count').textContent = `${list.length} game${list.length === 1 ? '' : 's'}`;
    fill($('all'), list);
  };
  $('chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    cat = b.textContent;
    $('chips').querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', x === b));
    render();
  });
  $('q').addEventListener('input', render);
  render();
})();
