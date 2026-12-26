# Session Handoff — Dropout Big Picture

**Last Committed Base:** `25d3330` (`master`, pushed to `origin/master`) — **uncommitted working-tree changes contain the completed & verified live Dropout.tv backend + castLabs ECS AppImage** (commit when ready).  
**Host OS / Test Machine:** Bazzite 45 (Kinoite / Fedora 45, `x86_64`, FUSE2 + FUSE3 + `mksquashfs` available)  
**Target:** Wrap official [Dropout.tv](https://watch.dropout.tv/) (Vimeo OTT) in a lightweight, controller-first 10-foot TV / SteamOS Big Picture AppImage — **zero piracy, zero DRM bypass**.

---

## 1. Current State (Live Dropout.tv Backend Complete & Verified)

### Live Backend & castLabs ECS Electron (`v45.5.0+wvcus`)
- **castLabs ECS Runtime & Widevine CDM:**
  - Switched `electron` to `castlabs/electron-releases#v45.5.0+wvcus` in [package.json](../package.json) and configured the castLabs `electronDownload` mirror in [electron-builder.yml](../electron-builder.yml).
  - [electron/main.ts](../electron/main.ts) awaits `components.whenReady()` (up to 60s on first launch for one-time Widevine CDM download, ~2ms on warm launches) before opening `BrowserWindow`, and resolves `preload.cjs` and `dist/index.html` via `app.getAppPath()` (avoiding Bun's static `__dirname` inlining in ESM packages).
  - Verified live `Widevine Content Decryption Module 4.10.3112.0` registration and `com.widevine.alpha` playback end-to-end on Bazzite once signed in.
- **Official Session & Auth:**
  - [electron/dropoutSession.ts](../electron/dropoutSession.ts): Configures `persist:dropout-official` partition with dynamic Chrome UA (`process.versions.chrome`), grants `mediaKeySystem` / `media` / `fullscreen` permissions for official `dropout.tv` / `vhx.tv` / `vimeo.com` HTTPS origins, sets proper official Referer headers, and bootstraps `window._current_user`, `window.VHX.config` JWT, and `#browse-component` hub rows from `https://watch.dropout.tv/browse` (auto-refreshing on `401`).
  - [electron/dropoutAuth.ts](../electron/dropoutAuth.ts): Official child-window sign-in at `https://watch.dropout.tv/login` (supports magic link or password, auto-closes when authenticated, never stores credentials) + `signOut`.
- **Live Catalog, Search, Watchlist & Progress:**
  - [electron/dropoutCatalog.ts](../electron/dropoutCatalog.ts): Fetches live Browse Hub shelves (`Featured`, `New Releases`, `Trending`, `Dimension 20`, `Dropout Originals`, `Game Changer`, etc.), All Series (`90` shows), multi-season episode lists, dual-type `v2` search (both shows & episodes), official `/me/watchlist` (`GET`/`PUT`/`DELETE`), official `watching` Continue Watching merged with `userData/watch-progress.json`, and official `embed.vhx.tv` playback sources with subtitle tracks & `nextEpisode` chaining.
- **Official Vimeo OTT Player Bridge & IPC:**
  - [electron/dropoutPlayer.ts](../electron/dropoutPlayer.ts) + [electron/preload.ts](../electron/preload.ts) + [src/adapters/bridge-types.ts](../src/adapters/bridge-types.ts): Exposes full `window.dropoutBridge` & `window.dropoutShell`, locks `<webview>` strictly to official Dropout/Vimeo HTTPS hosts in `persist:dropout-official`, forwards playback commands (`play`, `pause`, `seekRelative`, `seekTo`, `setCaptions`, `setCaptionSize`, `setQuality`), and emits live telemetry (`currentTime`, `duration`, `isPlaying`, `buffering`, `captionsAvailable`, `ended`, `error`) to [src/components/PlayerOverlay.tsx](../src/components/PlayerOverlay.tsx).
  - [scripts/dev-electron.ts](../scripts/dev-electron.ts): Local dev runner (`bun run dev:electron` for Vite HMR + local castLabs ECS; `bun run start:electron` for local production build).
- **Verification Status:** `41/41` unit tests passing (`577` assertions across `tests/navigation.test.ts`, `tests/adapters.test.ts`, `tests/dropoutBackend.test.ts`), `0` TypeScript errors, live AppImage built & verified at `release/Dropout-Big-Picture-0.1.0-x86_64.AppImage` (`124 MB`), live authenticated Dropout.tv video playback confirmed working by the user.

---

## 2. Environment Guardrails (Important for Next Agent)

- **Git:** Use `/usr/bin/git` directly (`/home/jtper/.local/bin/git` is a Fedora toolbox wrapper that fails inside the sandbox).
- **Bun / Node:** Use `/var/home/jtper/.bun/bin/bun` directly and pass `--bun` for package scripts (`/home/jtper/.local/bin/{node,npm,npx,pnpm,bun}` are toolbox wrappers that hang/fail inside the sandbox):
  ```bash
  /var/home/jtper/.bun/bin/bun --bun run typecheck
  /var/home/jtper/.bun/bin/bun test
  /var/home/jtper/.bun/bin/bun --bun run build
  /var/home/jtper/.bun/bin/bun build electron/main.ts --target=node --format=cjs --external=electron --outfile=dist-electron/main.cjs
  /var/home/jtper/.bun/bin/bun build electron/preload.ts --target=node --format=cjs --external=electron --outfile=dist-electron/preload.cjs
  /var/home/jtper/.bun/bin/bun --bun ./node_modules/electron-builder/cli.js --linux AppImage --config electron-builder.yml
  ```
- **Design System:** Follow [GEMINI.md](../GEMINI.md) strictly (squircles, sharp `border-radius: 0` thumbnails, clean white titles, box-free wavy yellow playing bar with value lift `#FEEA3B` → `#FFF6A8`, centered transport controls).

---

## 3. Next Session — Player, Auth & Home Scrolling QOL Polish (Before SteamOS)

Address these 6 user-requested QOL/bug items, rebuild the AppImage, and verify in live Electron:

1. **Signed-Out Landing Gate (Require Login Before Accessing Catalog):**
   - In live Electron mode (`window.dropoutBridge` present, `session.mode === 'live'`), when `!session.authenticated` (after initial auth check finishes), render a clean, 10-foot controller-friendly **Sign-In Landing Page** (Dropout Big Picture branding, brief explanation, primary `"Sign In to Dropout.tv"` button triggering `openSignInFlow()`, plus Exit/Settings option) instead of exposing the catalog/shows while signed out.
   - Once sign-in succeeds, transition smoothly into the full authenticated Home/Browse/My List/Continue Watching experience.
   - Keep `MockDropoutProvider` browser preview mode working unchanged (it defaults to authenticated mock session, and signing out in mock mode can also show the landing gate cleanly if desired — verify `tests/adapters.test.ts` stays green).

2. **Hide Duplicate Vimeo Native Play/Pause Button in Bottom-Left:**
   - Currently a native Vimeo play/pause button still appears in the bottom-left corner of the `<webview>` embed alongside our main HUD play/pause button.
   - Inspect the live `embed.vhx.tv` / Vimeo `player.js` DOM inside the `<webview>` (check all child frames too—note `insertCSS` in `electron/dropoutPlayer.ts` may only target the main frame or miss newer Vimeo `4.47.0` button selectors such as `button[data-play-button]`, `.vp-controls-wrapper`, `.PlayButton_module_*`, `[class*="PlayButton"]`, `[class*="ControlBar"]`, `[class*="controls"]`, etc.!).
   - Inject targeted CSS (or hide all non-video / non-caption sibling containers inside `#app` / `.vp-player-layout`) across the relevant frame(s) so **zero** native Vimeo chrome/buttons appear while keeping `<video>` and closed captions 100% visible.

3. **Raise Live Vimeo Closed Captions Above the Bottom Scrub Bar When HUD Is Visible:**
   - In preview mode `.player-cc-layer.is-raised` lifts captions when `hudVisible` is true, but in live mode Vimeo renders captions natively inside the `<webview>` (e.g., `.vp-captions` / `.vp-captions-wrapper` / `video::cue`), so they currently overlap the bottom scrub bar/HUD when the HUD wakes.
   - Add a `setHudVisible` command (e.g. `{ type: 'setHudVisible'; visible: boolean }`) on `PlayerBridgeCommand` (`src/adapters/bridge-types.ts` + `electron/dropoutPlayer.ts`) sent from `PlayerOverlay.tsx` whenever `hudVisible` changes.
   - In `electron/dropoutPlayer.ts`, dynamically adjust the live Vimeo caption container's bottom offset / `transform: translateY(...)` (inspect actual Vimeo caption DOM classes in live `<webview>` first to target the exact wrapper!) so captions smoothly rise cleanly above the bottom scrub bar & controls whenever the HUD is shown and settle back down when the HUD auto-hides.

4. **Add a Volume Slider (and Mute Toggle) to the Player HUD:**
   - Add volume/mute state + commands (`setVolume` `0..1`, `setMuted` `boolean`) to `PlayerBridgeCommand`, `LivePlayerState` (`volume`, `muted`), `electron/dropoutPlayer.ts` (reading/setting `video.volume` and `video.muted`), and `PlayerOverlay.tsx`.
   - Integrate a clean, Leanback-styled volume control (squircle button + expandable/inline horizontal slider matching our `#FEEA3B` accent & box-free minimalism) in the player bottom controls row without disturbing the dead-center `[Skip Back | Play/Pause | Skip Forward]` alignment (e.g., compact on the left side of the 3-column controls row where `.player-controls-spacer` currently sits, or cleanly integrated with full D-pad/keyboard/mouse support: left/right or up/down adjusts volume, `select` toggles mute, persists preference).

5. **Fix Homepage Vertical Scroll Cutoff at Top & Bottom Limits:**
   - Bug: When scrolling through shelves on the Homepage (`src/views/HomeView.tsx` + `src/styles/views.css`), at the top and bottom scroll limits part of the last visible shelf/card (title/metadata/edges) is often clipped and unreadable.
   - Inspect `HomeView`'s `computeVerticalOffset` (`translateY` / `maxScroll` calculation), `.home-view__shelves-viewport` overflow/padding, bottom clearance above `.controller-hints`, and hero-to-shelf spacing across `tv`, `handheld`, and `compact` display scales so the first and last shelves (including focus rings and full card titles/meta) always sit cleanly inside the readable viewport with generous bottom padding and zero clipping.

6. **Make Integrated Search On-Screen Keyboard Ortholinear:**
   - UX improvement: The current staggered/uneven row layout in `src/components/OnScreenKeyboard.tsx` (and `src/App.tsx` OSK navigation + `src/styles/views.css`) makes vertical D-pad/arrow navigation unpredictable and annoying.
   - Redesign `KEYBOARD_ROWS` into a strict **ortholinear grid** (uniform column count across character rows—e.g. a clean 6- or 7-column A–Z + 0–9 TV grid like YouTube Leanback / Apple TV, or aligned 10-column QWERTY grid—with predictable column-aligned vertical movement between every row and the action row `SPACE` / `BACK` / `CLEAR` / `SEARCH`, updating CSS Grid columns and `App.tsx` OSK navigation accordingly).

---

## 4. Phase 4 (After QOL Polish) — SteamOS Game Mode Integration

- Verify Gamescope fullscreen flags (`--fullscreen`, `--ozone-platform-hint=auto`, VA-API decode) on Steam Deck / Steam Machine.
- Set `desktopName` in `package.json` + `linux.syncDesktopName: true` in `electron-builder.yml` for clean Wayland/Gamescope `WM_CLASS` window association.
- Package & add as a Non-Steam Game with recommended Steam Input template (`Gamepad with Joystick Trackpad`) and optional SteamGridDB artwork helper script (see [docs/steamos-integration.md](./steamos-integration.md)).
