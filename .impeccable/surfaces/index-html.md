---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: ["play.html"]
---

## Scope

LootRush Games dev page: home (index.html) and game page (play.html). Mode: experience. The games are the work; the shelf presents them.

Audience: everyone, any device, a few minutes to spare. Job: pick a game and play it now. Content: games.json (title, tagline, tags, cover, colour, url, added). Games with no url are honestly "Coming soon". No invented player counts, ratings or reviews.

Run note: the user asked for no questions, so this was built unattended on the assigned direction. Code-led (no image generation on this harness).

## Direction contract

THESIS: The studio is a board-game café shelf. Each game is a boxed game you take down and open. It refuses the dark grid of identical thumbnail cards that every free-games portal ships.

OWN-WORLD: The ground is a painted café wall in deep bottle green. The shelves are warm oak planks with a lit front lip and a cast shadow. Each game is a printed box in its own colour: a front face with full-bleed art, a darker spine edge giving it thickness, and printed box facts in a corner panel. Display type is chunky printed box lettering (Bowlby One). Body type is Bricolage Grotesque. Price-tag style shelf labels act as category filters. A rules leaflet carries the about copy.

STORY: The visitor sees the shelf, understands it is a set of original games, sees the newest one face-out, opens it and plays. They can browse other boxes by pulling their spines or by shelf label.

FIRST VIEWPORT: A sign-painted studio name sits on the wall. Below it is one oak shelf, full width. On the left, the featured box stands face-out at full height (about 420px tall on desktop): art, title, tagline, and box facts (players, time, daily). Beside it, every other game stands spine-out with its title running vertically. The primary action is an "Open the box" button printed on the featured box's base, in the box's ink colour.

FORM: board-game café shelf, position 4 of 7 on the grounded list; seed:5d59e4a5e1a2c67b.
Raise (from japanese-high-density-web): a strict unit system. Box sizes, shelf heights and spacing all derive from one 8px unit and fixed box ratios, so the shelf tiles cleanly as games grow.
Raise (from boarding-pass gate board): one colour is reserved for change. The coral "New" price tag is the only coral on the page.
Signature interaction: pulling a spine slides that box off the shelf and swaps it face-out, using a View Transition with a translate and clip fallback. Motion grammar: boxes move like physical objects (lift, slide, settle) with exponential ease-out. Reduced motion swaps instantly.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
