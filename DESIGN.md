---
name: LootRush Games
description: A clean daily-games front page where each game's illustrated scene does the talking.
colors:
  bg: "#ffffff"
  ink: "#17140f"
  mute: "#6a645b"
  line: "#e9e5de"
  soft: "#f5f2ec"
  gold: "#ffc93c"
  oak: "#c8894a"
  oak-dark: "#8c5526"
  new-tag: "#ff5a3c"
typography:
  display:
    fontFamily: "Bowlby One, Bricolage Grotesque, sans-serif"
    fontSize: "3.6rem"
    fontWeight: 400
    lineHeight: 1
  section:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "1.3rem"
    fontWeight: 800
  body:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  overline:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 800
    letterSpacing: "0.08em"
rounded:
  sm: "8px"
  md: "14px"
  lg: "18px"
  pill: "999px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "48px"
components:
  pill-dark:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.bg}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
  game-card-thumb:
    backgroundColor: "{colors.soft}"
    rounded: "{rounded.md}"
  workshop-card:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.mute}"
    rounded: "{rounded.md}"
---

# Design System: LootRush Games

## Overview

This is a quiet white front page modelled on the layout of daily-games sites, so the colour comes from each game's own illustrated scene. At the top are the date-led headline "Today's Games", a Daily puzzles panel with a countdown to midnight, and a strip with a greeting and the newest game. Below that are sections of four-across game cards, each ending in a "More on the way" card, then a compact list of every game and a soft footer. The brand lives in the LootRush chest logo, the Bowlby One headline and the scene art.

## Colors

- Ground: **bg** white. Text: **ink** `#17140f`. Secondary text: **mute** `#6a645b`. Hairlines: **line**. Panels: **soft** `#f5f2ec`.
- **Gold** is used for selection highlights. **Oak** is used for focus rings.
- **New tag** coral appears only on the New badge.
- The scene art carries all the saturated colour. Interface chrome never competes with it.

## Typography

- Bowlby One is used only for the page headline and the game-page title.
- Bricolage Grotesque is used for everything else: 800-weight section headings, tracked uppercase overlines, and 16px body text.

## Layout

- The content column is 1000px wide.
- Game sections are a 4-column grid: 2 columns below 820px, and the phone layout keeps 2.
- The all-games list uses 3 columns, dropping to 1.
- The 2px ink rule under the hero divides the masthead from the strip.

## Elevation & Depth

Elevation is flat at rest. Card thumbnails lift 3px with a soft shadow on hover, and the scene inside scales to 1.05. The header gets a hairline and shadow once the page scrolls.

## Components

- **Game card:** a 16:10 scene thumbnail with New, Daily or Coming soon badges, then a 36px icon, the title and a one-line tagline.
- **Workshop card:** the chest mark with "More on the way". It fills the end of a section row.
- **Daily chip:** a white pill with the game icon, used in the Daily puzzles panel.
- **Game page:** a title row with the icon, Full screen and Open in a new tab buttons, then the game in a rounded frame and a "More games" grid.

## Do's and Don'ts

### Do:
- Give every new game a 640×400 scene in `assets/scene-<slug>.svg` and a 64px icon.
- Group games with the `section` field in games.json.

### Don't:
- Don't put colour in the interface chrome. The scenes carry it.
- Don't use coral anywhere except the New badge.
