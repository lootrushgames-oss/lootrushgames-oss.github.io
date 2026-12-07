---
name: LootRush Games
description: A board-game café shelf of original browser games.
colors:
  wall: "#17402e"
  wall-deep: "#0f2e20"
  wall-lit: "#22573f"
  chalk: "#f2f6ef"
  chalk-soft: "#b8d2c2"
  oak: "#c8894a"
  oak-dark: "#8c5526"
  oak-lip: "#e2a868"
  gold: "#ffc93c"
  paper: "#fbfaf6"
  paper-ink: "#1d2a22"
  new-tag: "#ff5a3c"
typography:
  display:
    fontFamily: "Bowlby One, Bricolage Grotesque, sans-serif"
    fontSize: "4.25rem"
    fontWeight: 400
    lineHeight: 0.98
    letterSpacing: "0em"
  box-title:
    fontFamily: "Bowlby One, sans-serif"
    fontSize: "2.1rem"
    fontWeight: 400
    lineHeight: 1
  body:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "0.8rem"
    fontWeight: 800
    letterSpacing: "0.03em"
rounded:
  box: "6px"
  lid: "10px"
  pill: "999px"
spacing:
  unit: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "40px"
components:
  button-open:
    backgroundColor: "{colors.paper-ink}"
    textColor: "{colors.gold}"
    rounded: "{rounded.pill}"
    padding: "12px 20px"
  label-filter:
    backgroundColor: "{colors.chalk-soft}"
    textColor: "{colors.wall-deep}"
    padding: "4px 12px 4px 20px"
  label-filter-active:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.paper-ink}"
  leaflet:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.paper-ink}"
    padding: "40px 48px"
---

# Design System: LootRush Games

## Overview

The site is a board-game café shelf. The wall is painted bottle green, the shelves are oak planks, and every game is a printed box. The newest game stands face-out on the top shelf, and the rest stand spine-out beside it. Pulling a spine brings that box forward. Opening a box goes to the game page, where the box's lid becomes the header and the tray holds the game.

The games bring their own colour, and the wall, the oak and the paper never compete with them. The page deliberately avoids the dark grid of identical thumbnail cards that most free-game portals use.

## Colors

### Primary
- **Wall** `#17402e`, deepening to **Wall Deep** `#0f2e20` down the page, with a slightly lighter **Wall Lit** `#22573f` at the top. This is the ground everywhere.
- **Chalk** `#f2f6ef` is for text on the wall. **Chalk Soft** `#b8d2c2` is for secondary text, which is tinted from the wall's own hue, never gray.

### Secondary
- **Oak** `#c8894a`, **Oak Lip** `#e2a868` and **Oak Dark** `#8c5526` are used for shelves, the footer skirting board and the logo chest.
- **Gold** `#ffc93c` is the star in the logo, the active filter label, focus rings and text selection.

### Neutral
- **Paper** `#fbfaf6` with **Paper Ink** `#1d2a22` is used for the House rules leaflet, stickers and the "coming soon" tray.

### Named Rules
- **The box owns its colour.** Each game's `color` and `ink` in games.json paint its box, spine, lid and tray. No other element borrows them.
- **One colour means "new".** Coral `#ff5a3c` appears only on the New price tag.

## Typography

**Bowlby One** is chunky printed box lettering, used for headlines, box titles, spines and stickers. **Bricolage Grotesque** is used for everything else.

### Hierarchy
- Page headline: 2.4–4.25rem, line-height 0.98.
- Section heading: 1.8–2.6rem, balanced.
- Box title: 1.15–2.1rem.
- Body: 17px/1.5. Taglines are set in weight 600.
- Labels, facts and spine category: 0.7–0.8rem, weight 800, uppercase, tracked.

## Layout

Everything is sized from an 8px unit. Rows of boxes always sit on a plank: the top shelf has one continuous plank, and the rack below draws a plank segment under each grid cell, so the segments join into one shelf per row. Boxes keep fixed ratios: the art is square and the box is about 0.72 wide to 1 tall. On phones the featured box is 54vw wide so every spine still fits, and the rack shows two boxes per row.

## Elevation & Depth

Depth comes from physical objects, never from glows. Each box has a skewed darker side, and every object casts a shadow down and to the left, as if the light were up and to the right. Shadows always have an offset and a blur.

## Shapes

Boxes have a 6px radius at the top and 2px at the bottom. The lid and tray use 10px. Buttons and the search field are pills. Price tags use a notched five-point clip with a punched hole. Stickers are circles rotated 12°.

## Components

### Buttons
- **Open the box** is a pill in the box's ink colour with text in the box's colour. It lifts 2px on hover.

### Chips
- **Shelf labels** are price tags. They're chalk-soft at rest and gold when active.

### Cards / Containers
- **Box (face-out):** art, then a band with the title, tagline, facts and the Open the box button. Shows a Coming soon sticker when `url` is empty and a New tag for 30 days after `added`.
- **Spine:** a vertical title, the cover icon and the first tag. Pulling it uses a view transition.
- **Leaflet:** paper turned -1°, holding the House rules.

### Navigation
The header is the logo sign plus text links. The game page has "Back to the shelf".

## Do's and Don'ts

### Do:
- Add a game by adding an entry to games.json with authored box art in `assets/box-<slug>.svg`.
- Keep every action reachable in the first viewport on 1440×900 and 390×844.

### Don't:
- Don't add glows, radial halos, gradient text or glass effects.
- Don't use the coral anywhere except the New tag.
- Don't put a game on the shelf without its own box art.
