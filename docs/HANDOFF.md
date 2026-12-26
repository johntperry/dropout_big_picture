# Session Handoff — Dropout Big Picture

**Last Committed Base:** `7d2ad4b` (`master`, pushed to `origin/master`) — **working tree holds the complete `v0.1.0` release candidate** (staged/unstaged, ready to commit and tag `v0.1.0`).  
**Host OS / Test Machine:** Bazzite 45 (Kinoite / Fedora 45, `x86_64`, FUSE2 + FUSE3 + `mksquashfs` available)  
**Target:** Controller-first 10-foot TV & SteamOS Big Picture AppImage wrapping official [Dropout.tv](https://watch.dropout.tv/) (Vimeo OTT + castLabs ECS Widevine CDM) — **zero piracy, zero DRM bypass**.

---

## 1. Current State (`v0.1.0` Release Candidate — Complete & Verified)

### Live Backend & castLabs ECS Runtime (`v45.5.0+wvcus`)
- **Widevine CDM & Session:** [electron/main.ts](../electron/main.ts) awaits `components.whenReady()` (one-time ~15s Widevine download, ~2ms warm start). [electron/dropoutSession.ts](../electron/dropoutSession.ts) manages `persist:dropout-official`, media/EME permissions, Referer headers, and JWT/hub bootstrap.
- **Official Auth & Catalog:** [electron/dropoutAuth.ts](../electron/dropoutAuth.ts) (`openSignInFlow` / `signOut`) and [electron/dropoutCatalog.ts](../electron/dropoutCatalog.ts) (Browse Hub shelves, all 90+ series, multi-season episodes, dual-type search, `/me/watchlist`, Continue Watching + local `watch-progress.json`, `previousEpisode` & `nextEpisode` chaining).
- **Multi-Frame Vimeo Player Controller:** [electron/dropoutPlayer.ts](../electron/dropoutPlayer.ts) injects chrome-hiding CSS (classic `.vp-*` + modern Vimeo 4.x CSS-module/button selectors) and HUD-aware caption-lift/size CSS across **all frames** (`contents.mainFrame.framesInSubtree`), plus volume/mute/seek/caption telemetry & commands.

### 10-Foot UI, Steam Deck UX & VacuumTube Controls
- **Auth Gate & Left Rail:** Unauthenticated sessions gate behind [SignedOutGate.tsx](../src/components/SignedOutGate.tsx). **Exit Big Picture** sits directly below **Settings** inside [NavRail.tsx](../src/components/NavRail.tsx) (removed from SettingsDrawer), and pressing `Back` a second time while already on the left rail exits the app.
- **Dynamic Auto-Scaling:** `displayScale` defaults to `'auto'` in [useNavigation.ts](../src/navigation/useNavigation.ts) (`detectDisplayScale`), live-switching between `handheld` (`1280×800`) and `tv` (`≥1600×960`) on resize/dock events while preserving manual `handheld`, `tv`, and `compact` overrides.
- **Home & Settings Polish:** Vertical (`poster`) show cards are image-only in [MediaCard.tsx](../src/components/MediaCard.tsx) so `Featured`/`Popular Series` headers never clip on Steam Deck; horizontal cards keep title/meta without redundant genre subtitles. TV hero height (`40vh`) and poster sizing (`256px`) tuned in [tokens.css](../src/styles/tokens.css). [HomeView.tsx](../src/views/HomeView.tsx) uses `ResizeObserver` + top-safe bounds; [SettingsDrawer.tsx](../src/components/SettingsDrawer.tsx) scrolls cleanly back to `top: 0` on Row 0.
- **Search Keyboard:** [OnScreenKeyboard.tsx](../src/components/OnScreenKeyboard.tsx) uses a 7-column YouTube Leanback ortholinear grid wrapping at `G` (`A–G`, `H–N`, `O–U`, `V–Z - '`, `1–7`, `8 9 0 , . & ?`) over 4 aligned action keys (`Space`, `Back`, `Clear`, `Search`).
- **Player HUD & Controls:** [PlayerOverlay.tsx](../src/components/PlayerOverlay.tsx) opens with HUD visible and centered **Play/Pause** focused (holding auto-hide until live streams are ready), removes all center-screen pop-up status toasts, adds left-aligned volume slider + mute toggle, supports pointer-captured click-and-hold scrub bar dragging, and matches VacuumTube gamepad bindings:
  - Bumpers (`L1`/`R1`, `LB`/`RB`, `[`/`]`): Previous / Next episode
  - Triggers (`L2`/`R2`, `LT`/`RT`, `J`/`L`): Seek `±10s` (hold to pan continuously)
  - `View (Back)` / `Start (☰)` (and `-`/`=`): Volume Down / Up during playback

### Packaging, Licensing & Release Pipeline
- **License & Metadata:** Added MIT [LICENSE](../LICENSE), `"author"`, `"license": "MIT"`, and `"desktopName": "dropout-big-picture.desktop"` in [package.json](../package.json), plus `syncDesktopName: true` in [electron-builder.yml](../electron-builder.yml) (0 `electron-builder` warnings).
- **SteamOS Artwork & Docs:** Official high-res Dropout Hero, transparent Logo, Portrait/Wide Covers, and Icon staged in `build/steam-artwork/` and `release/steam-artwork/`. Concise Steam Deck setup instructions added to [README.md](../README.md).
- **GitHub Releases Workflow:** [.github/workflows/release.yml](../.github/workflows/release.yml) runs `typecheck`, `bun test`, builds the AppImage, zips `build/steam-artwork/`, generates `SHA256SUMS.txt`, and publishes a GitHub Release on `v*.*.*` tag pushes or manual `workflow_dispatch`.
- **Verification:** `0` TypeScript errors, `45/45` unit tests passing (`659` assertions), visually verified in Chromium at `1280×800` and `1920×1080`, local AppImage built at `release/Dropout-Big-Picture-0.1.0-x86_64.AppImage` (`124 MB`).

---

## 2. Environment Guardrails

- **Git:** Invoke `/usr/bin/git` directly (`/home/jtper/.local/bin/git` wraps a toolbox binary that fails inside the sandbox).
- **Bun / Node:** Invoke `/var/home/jtper/.bun/bin/bun` directly and pass `--bun` for package scripts:
  ```bash
  /var/home/jtper/.bun/bin/bun --bun run typecheck
  /var/home/jtper/.bun/bin/bun test
  /var/home/jtper/.bun/bin/bun --bun run build
  /var/home/jtper/.bun/bin/bun build electron/main.ts --target=node --format=cjs --external=electron --outfile=dist-electron/main.cjs
  /var/home/jtper/.bun/bin/bun build electron/preload.ts --target=node --format=cjs --external=electron --outfile=dist-electron/preload.cjs
  /var/home/jtper/.bun/bin/bun --bun ./node_modules/electron-builder/cli.js --linux AppImage --config electron-builder.yml
  ```
- **Design System:** Follow [GEMINI.md](../GEMINI.md) strictly.

---

## 3. Pre-Release Check (`v0.1.0`)

- **Important `.gitignore` note before committing:** `.gitignore` currently ignores `*.png` (under `# LaTeX-common filetypes`), which leaves `build/icon.png` and `build/steam-artwork/{dropout-icon,dropout-logo,dropout-grid-portrait}.png` untracked. Add `!build/**/*.png` to `.gitignore` (or `git add -f` those 4 PNGs) before pushing so `.github/workflows/release.yml` includes the app icon and full SteamOS artwork zip.
- **Cut `v0.1.0`:** Commit working tree, push `master`, then `git tag v0.1.0 && git push origin v0.1.0`.
- **Hardware smoke check on Steam Deck:** Confirm live Vimeo `<webview>` chrome hiding, HUD caption lift, trigger hold-to-pan, and `View`/`Start` volume controls in SteamOS Gaming Mode.

---

## 4. Potential Future Changes to Consider (`v0.2.0+`)

1. **Flatpak Packaging & Self-Hosted Flatpak Repo (SteamOS Discover Updates):**
   - Package the castLabs ECS Electron build with `zypak` + `flatpak-builder` in GitHub Actions and publish an OSTree Flatpak repo on GitHub Pages (or evaluate Flathub submission). Gives native Discover updates and a permanent `flatpak run` Steam shortcut without re-downloading AppImages.
2. **In-App / AppImage Auto-Updater:**
   - Wire `electron-updater` against GitHub Releases (using the `latest-linux.yml` and embedded AppImage blockmap already generated by `electron-builder`) for in-app update notifications/delta updates, or document Gear Lever GitHub Release tracking.
3. **Gamescope-Safe In-Window Sign-In Flow:**
   - SteamOS Gaming Mode's single-window Gamescope compositor can handle secondary popup `BrowserWindow`s inconsistently. If first-time login in Gaming Mode needs to work without Desktop Mode, add an optional in-window `<webview>` login modal when `GAMESCOPE_WAYLAND_DISPLAY` is detected.
4. **Native SteamOS On-Screen Keyboard Integration:**
   - Implement `window.dropoutBridge.app.openSteamKeyboard` (via `steam://open/keyboard` or a Steamworks helper) as an optional companion to the built-in 7-column Leanback keyboard.
5. **Live Vimeo Stream Quality Control & Resume Polish:**
   - Hook `setQuality` in [electron/dropoutPlayer.ts](../electron/dropoutPlayer.ts) directly into Vimeo's live player quality selector (in addition to `localStorage` preference) and consider an optional in-player playback speed toggle (`1x`, `1.25x`, `1.5x`, `2x`).
6. **Steam Deck One-Line Installer Script & CI Workflow:**
   - Add `scripts/install-steamos.sh` (fetches latest GitHub Release AppImage into `~/Applications/`, sets `+x`, creates `.desktop` + icon) and `.github/workflows/ci.yml` to run `typecheck` + `bun test` on every push/PR.
