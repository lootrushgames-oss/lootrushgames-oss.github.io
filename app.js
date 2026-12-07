// LootRush Games shelf. Every game lives in games.json; add an entry there to put a new box on the shelf.
(async () => {
  const $ = (id) => document.getElementById(id);
  $('yr').textContent = new Date().getFullYear();

  let games = [];
  try { games = await (await fetch('games.json', { cache: 'no-cache' })).json(); }
  catch { games = []; }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isNew = (g) => g.added && Date.now() - new Date(g.added).getTime() < 30 * 864e5;
  const link = (g) => `play.html?g=${encodeURIComponent(g.slug)}`;
  const colors = (g) => `--c:${esc(g.color)};--ink:${esc(g.ink || '#111')}`;
  const byNewest = (a, b) => String(b.added).localeCompare(String(a.added));
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const arrow = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  // A box standing face-out. `big` is the featured box on the top shelf.
  const box = (g, big) => {
    const tag = big ? 'article' : 'a';
    const href = big ? '' : ` href="${link(g)}" aria-label="${esc(g.title)}: ${esc(g.tagline)}"`;
    return `
    <${tag} class="box"${href} style="${colors(g)}">
      ${isNew(g) ? '<span class="tag-new">New</span>' : ''}
      <div class="box-art"><img src="${esc(g.box || g.cover)}" alt="" width="300" height="300">${g.url ? '' : '<span class="sticker">Coming<br>soon</span>'}</div>
      <div class="box-band">
        ${big ? `<h2 class="box-title">${esc(g.title)}</h2>` : `<h3 class="box-title">${esc(g.title)}</h3>`}
        <p class="box-tag">${esc(g.tagline)}</p>
        ${big ? `<ul class="facts">${(g.facts || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
        <a class="open" href="${link(g)}">${g.url ? 'Open the box' : 'Take a look'} ${arrow}</a>` : ''}
      </div>
    </${tag}>`;
  };
  const rack = (el, list) => {
    el.innerHTML = list.length
      ? list.map((g) => `<div>${box(g, false)}</div>`).join('')
      : '<p class="empty">Nothing on the shelf matches that. Try another word or label.</p>';
  };

  // ---------- Play page: the box, opened ----------
  if ($('stage')) {
    const g = games.find((x) => x.slug === new URLSearchParams(location.search).get('g'));
    if (!g) { location.replace('./'); return; }
    document.title = `${g.title} | LootRush Games`;
    $('lid').setAttribute('style', colors(g));
    $('tray').setAttribute('style', colors(g));
    $('lid').innerHTML = `
      <img src="${esc(g.cover)}" alt="" width="56" height="56">
      <div><h1>${esc(g.title)}</h1><p>${esc(g.tagline)}</p></div>
      ${g.url ? `<div class="actions">
        <button class="open" id="fs" type="button">Full screen</button>
        <a class="open quiet" href="${esc(g.url)}" target="_blank" rel="noopener">Open in a new tab</a>
      </div>` : ''}`;
    if (g.url) {
      $('stage').innerHTML = `<iframe src="${esc(g.url)}" title="${esc(g.title)}" allow="fullscreen; autoplay; clipboard-write" allowfullscreen></iframe>`;
      $('fs').onclick = () => { const f = $('stage').querySelector('iframe'); (f.requestFullscreen || f.webkitRequestFullscreen)?.call(f); };
    } else {
      $('stage').innerHTML = `
        <div class="soon">
          <img src="${esc(g.box || g.cover)}" alt="${esc(g.title)} box art" width="260" height="260">
          <div>
            <h2>Still being finished</h2>
            <p>${esc(g.title)} isn't playable here yet. We're putting the last pieces in the box, so check back soon.</p>
            <a href="./#games">Browse the rest of the shelf</a>
          </div>
        </div>`;
    }
    rack($('rack'), games.filter((x) => x !== g).sort(byNewest));
    return;
  }

  // ---------- Home: the top shelf ----------
  const order = [...games].sort(byNewest);
  let featured = order.find((g) => g.featured) || order[0];

  const drawShelf = () => {
    if (!featured) { $('shelf').innerHTML = ''; return; }
    const others = order.filter((g) => g !== featured);
    $('shelf').innerHTML = box(featured, true) + others.map((g) => `
      <button class="spine" type="button" data-slug="${esc(g.slug)}" style="${colors(g)}" aria-label="Take ${esc(g.title)} off the shelf">
        <img src="${esc(g.cover)}" alt="" width="40" height="40">
        <b>${esc(g.title)}</b>
        <small>${esc((g.tags || [])[0] || '')}</small>
      </button>`).join('') + '<img class="bookend" src="assets/logo-mark.svg" alt="" width="160" height="155">';
    $('hint').textContent = others.length ? 'Tap a box on the shelf to take it down.' : '';
  };
  drawShelf();

  $('shelf').addEventListener('click', (e) => {
    const spine = e.target.closest('.spine'); if (!spine) return;
    const next = games.find((g) => g.slug === spine.dataset.slug); if (!next) return;
    const swap = () => {
      featured = next; drawShelf();
      $('shelf').querySelector('.open')?.focus({ preventScroll: true });
    };
    if (!document.startViewTransition || reduceMotion) return swap();
    // The pulled spine becomes the face-out box: name both ends of the move.
    spine.style.viewTransitionName = 'pulled';
    document.startViewTransition(() => {
      swap();
      $('shelf').querySelector('.box').style.viewTransitionName = 'pulled';
    });
  });

  // ---------- Home: every game, filtered by shelf label and search ----------
  const cats = ['All', ...new Set(games.flatMap((g) => g.tags || []))];
  let cat = 'All';
  $('labels').innerHTML = cats.map((c) => `<button class="label" type="button" aria-pressed="${c === cat}">${esc(c)}</button>`).join('');
  const draw = () => {
    const q = $('q').value.trim().toLowerCase();
    rack($('rack'), games.filter((g) =>
      (cat === 'All' || (g.tags || []).includes(cat)) &&
      (!q || `${g.title} ${g.tagline} ${(g.tags || []).join(' ')}`.toLowerCase().includes(q))
    ).sort((a, b) => a.title.localeCompare(b.title)));
  };
  $('labels').addEventListener('click', (e) => {
    const b = e.target.closest('.label'); if (!b) return;
    cat = b.textContent;
    $('labels').querySelectorAll('.label').forEach((x) => x.setAttribute('aria-pressed', x === b));
    draw();
  });
  $('q').addEventListener('input', draw);
  draw();
})();
