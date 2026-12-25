---
description: Dropout Big Picture UI design system, 10-foot Leanback ergonomics, player HUD conventions, and adapter boundaries.
---

# Dropout Big Picture — Workspace Guidelines

## Legitimate Wrapper Boundary
- Never pirate Dropout or bypass DRM. Keep all catalog, authentication, and video playback isolated behind `DropoutProvider` (`src/adapters/types.ts`) and `window.dropoutBridge` (`src/adapters/bridge-types.ts`) so live builds authenticate against official Dropout.tv sessions and mount the official Vimeo OTT player.

## Visual & UI Conventions
- **Squircles over pills/circles:** Use squircle geometry (`--radius-squircle-sm/md/lg` with `corner-shape: squircle`) instead of full `999px` pills or `50%` circles on buttons, badges, toggles, keycaps, chips, and controls.
- **Simple, sharp thumbnails & clean titles:** Keep poster and episode thumbnails sharp-cornered (`border-radius: 0`) with no play-icon badge overlays, no baked-in colored stripes/pills, and no unnecessary colored highlights. Keep show, episode, and shelf titles clean white (`--text-primary`) across all states (do not tint titles yellow on focus).
- **Minimal, filler-free headers:** Omit shelf item counters (`1 / 4`, `6`) and filler description blurbs on Home/Browse headers; keep section headers to crisp titles. Ensure the `DROPOUT / BIG PICTURE` logo mark stays bold and legible at 10-foot distance.
- **True 10-foot TV scaling with distinct media presets:** Keep `data-scale="tv"` scaled up to YouTube Leanback living-room proportions (`~3.5` landscape cards across `1920px`) while preserving distinct `handheld` (Steam Deck `1280×800`) and `compact` scales in `src/styles/tokens.css`. Use flexible `min-height` / `height: auto` on heroes so long episode titles never clip at the top edge.
- **No duplicate button glyphs:** Do not include literal `+` or `✓` prefixes in button labels when a Lucide icon (`<Plus />` / `<Check />`) is already rendered alongside the text.

## Player HUD & Spatial Input Conventions
- **Content-first Leanback HUD:** Keep transport controls (`Skip Back`, `Play/Pause`, `Skip Forward`) centered at the bottom and secondary controls (`Next`, `CC`, `Settings` gear) compact on the right; tuck quality, captions, and caption size (`Small`–`Extra Large`) into a compact Playback Settings popover that clears the timeline.
- **Box-free focused playing bar & yellow value lift:** Never wrap the scrubber row in a yellow focus box—emphasize the bar and borderless theme-yellow playing square (`18px` resting / `24px` focused) directly. Hide the unplayed gray rail beneath the played track. Keep the animated wiggle localized to ~3 wide (`56px`) decaying wavelengths near the playhead on a single continuous SVG path, lightening the theme yellow's value toward pale yellow (never shifting to another hue like pink) to create a clean tonal cutoff against the pure `#FEEA3B` playing square.
- **Clean skip animations:** Use curved left/right side arcs with centered bold `+/-10s` text (no chevrons).
- **Keyboard/gamepad hygiene:** Prevent default browser activation on `Enter` in `InputManager` outside text inputs so keyboard navigation never double-triggers native `<button>` clicks.
