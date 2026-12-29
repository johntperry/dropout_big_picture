# SteamOS & Electron (castLabs ECS) Integration Guide

Dropout Big Picture is built as a pure, controller-first 10-foot web frontend that runs standalone in a browser for development and plugs into a DRM-capable **castLabs Electron for Content Security (ECS)** wrapper on SteamOS / Linux / desktop via `window.dropoutBridge`.

> **Compliance principle:** This architecture never strips DRM, scrapes unauthorized streams, or stores passwords. Authentication and video playback are delegated directly to official `Dropout.tv` / Vimeo OTT sessions inside an authenticated Electron partition.

---

## 1. Electron Main & Preload Wiring (`window.dropoutBridge`)

The frontend reads `window.dropoutBridge` (typed in `src/adapters/bridge-types.ts`). When absent, the app falls back to its local preview adapter; when present, every catalog, auth, player, and app lifecycle action routes over Electron's `ipcRenderer.invoke` bridge.

### Recommended `preload.ts`

```ts
import { contextBridge, ipcRenderer } from 'electron';
import type { DropoutElectronBridge } from '../src/adapters/bridge-types';

const bridge: DropoutElectronBridge = {
  platform: process.env.STEAMOS ? 'steamos' : 'linux',
  version: process.env.npm_package_version ?? '0.1.0',

  auth: {
    getSession: () => ipcRenderer.invoke('dropout:auth:getSession'),
    openSignInFlow: (email?: string) =>
      ipcRenderer.invoke('dropout:auth:openSignInFlow', email),
    signOut: () => ipcRenderer.invoke('dropout:auth:signOut'),
  },

  catalog: {
    getFeaturedSeries: () => ipcRenderer.invoke('dropout:catalog:featured'),
    getHomeShelves: () => ipcRenderer.invoke('dropout:catalog:shelves'),
    getAllSeries: () => ipcRenderer.invoke('dropout:catalog:allSeries'),
    getSeriesBySlug: (slug: string) =>
      ipcRenderer.invoke('dropout:catalog:seriesBySlug', slug),
    getContinueWatching: () =>
      ipcRenderer.invoke('dropout:catalog:continueWatching'),
    getMyListSlugs: () => ipcRenderer.invoke('dropout:catalog:myList'),
    toggleMyList: (slug: string) =>
      ipcRenderer.invoke('dropout:catalog:toggleMyList', slug),
    search: (query: string) => ipcRenderer.invoke('dropout:catalog:search', query),
  },

  player: {
    getPlaybackSource: (episodeId: string) =>
      ipcRenderer.invoke('dropout:player:getSource', episodeId),
    saveWatchProgress: (episodeId: string, watchedSeconds: number) =>
      ipcRenderer.invoke('dropout:player:saveProgress', episodeId, watchedSeconds),
    sendCommand: (command) =>
      ipcRenderer.invoke('dropout:player:command', command),
  },

  app: {
    reload: () => ipcRenderer.send('dropout:app:reload'),
    quit: () => ipcRenderer.send('dropout:app:quit'),
    toggleFullscreen: () => ipcRenderer.invoke('dropout:app:toggleFullscreen'),
    openSteamKeyboard: (initialText?: string) =>
      ipcRenderer.invoke('dropout:app:openSteamKeyboard', initialText),
  },
};

contextBridge.exposeInMainWorld('dropoutBridge', bridge);
```

### Main Process Security & Session Partition

- Always enable `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true` on the UI `BrowserWindow`.
- Persist the official Dropout.tv login cookies in a dedicated Electron session partition (`persist:dropout-official`) so magic-link authentication survives restarts without touching system browser profiles.
- Initialize castLabs ECS Widevine CDM before creating the window:

```ts
import { app, components } from 'electron';

app.whenReady().then(async () => {
  await components.whenReady();
  // Create main BrowserWindow pointing to bundled dist/index.html
});
```

---

## 2. Mounting the Official Vimeo OTT Player in `PlayerOverlay`

`src/components/PlayerOverlay.tsx` renders a dedicated `.player-embed-slot` container whenever `window.dropoutBridge` is present.

### Recommended `WebContentsView` Overlay Strategy

1. When the user starts an episode, `PlayerOverlay` mounts `.player-embed-slot` with `data-embed-url={source.embedUrl}`.
2. The Electron main process opens a child `WebContentsView` using the same `persist:dropout-official` session partition, sized to match the full viewport behind the translucent HUD (or positioned inside the slot bounds) and loads the authenticated official Dropout.tv / Vimeo OTT episode URL.
3. Controller actions inside `PlayerOverlay` (`play`, `pause`, `seekRelative`, `seekTo`, `setCaptions`, `setQuality`) call `window.dropoutBridge.player.sendCommand(...)`.
4. The main process forwards those commands to the official Vimeo Player SDK / `<video>` controller inside the child view and relays timecode updates back to keep the Leanback scrub bar and watch-progress sync accurate.
5. On `Exit` (`B`), `PlayerOverlay` flushes watch progress via `saveWatchProgress` and closes, signaling main to hide/destroy the playback `WebContentsView`.

---

## 3. SteamOS Gamescope, Hardware Decode & Steam Input

### Recommended Chromium / Electron Launch Flags on SteamOS

Apply these flags in the launcher script (or `app.commandLine.appendSwitch` in `main.ts`) for smooth 60 fps 1080p/4K playback on Steam Deck APU (AMD Van Gogh / RDNA 2):

```bash
dropout-big-picture \
  --fullscreen \
  --ozone-platform-hint=auto \
  --enable-features=VaapiVideoDecodeLinuxGL,VaapiVideoDecoder,UseOzonePlatform \
  --ignore-gpu-blocklist \
  --enable-gpu-rasterization \
  --enable-zero-copy \
  --disable-features=UseChromeOSDirectVideoDecoder
```

- **Gamescope (Gaming Mode):** SteamOS launches Non-Steam Games inside Gamescope automatically. Avoid forcing `--ozone-platform=wayland` if your Electron build hits cursor/fullscreen quirks under Gamescope; `--ozone-platform-hint=auto` (XWayland fallback) is the most reliable default on SteamOS 3.5+.
- **Native SteamOS On-Screen Keyboard:** To trigger Steam's native Deck OSK from `openSteamKeyboard`, invoke `steam://open/keyboard` or use Steamworks `ShowGamepadTextInput` if bundling a Steamworks helper. The built-in `OnScreenKeyboard` component already works out of the box with pure D-pad input when native OSK is unavailable.

### Recommended Steam Input Template

Select **Gamepad with Joystick Trackpad** (standard XInput gamepad layout):

| Control | Big Picture Action |
| --- | --- |
| D-Pad / Left Stick | Focus navigation, scrub left/right |
| `A` | Select / Play / Pause |
| `B` | Back / Close overlay / Exit player |
| `X` | Jump to Search |
| `Y` | Cycle Captions (in Player) / Secondary action |
| `L1` / `R1` | Previous/Next Season · Seek `-10s` / `+10s` (in Player) |
| `Menu` (`≡`) | Open DeckTube-style Quick Settings Drawer |

---

## 4. Packaging & Adding as a Non-Steam Game

### Building Frontend Assets

```bash
/var/home/jtper/.bun/bin/bun run build
```

Bundle the resulting `dist/` directory inside your castLabs ECS Electron app and package with `electron-builder`:

- **AppImage (fastest for Steam Deck):**
  - Target `AppImage` (`x64`).
  - Place `DropoutBigPicture.AppImage` in `~/Applications/` and run `chmod +x ~/Applications/DropoutBigPicture.AppImage`.
- **Flatpak *(recommended on SteamOS immutable root)*:**
  - Manifest lives in `packaging/flatpak/uk.johnperry.dropout-big-picture.yml` (based on `org.freedesktop.Platform//25.08` + `org.electronjs.Electron2.BaseApp//25.08` with `zypak-wrapper`, `strip: false`, and `no-debuginfo: true`).
  - Grants `--share=ipc`, `--share=network`, `--socket=x11`, `--socket=pulseaudio`, `--device=all`, `--filesystem=/run/udev:ro`, and `--talk-name=org.freedesktop.ScreenSaver`.
  - Published via Cloudflare R2 (`https://flatpak.johnperry.uk/`); see [docs/flatpak-cloudflare-r2.md](./flatpak-cloudflare-r2.md).

### Adding to Steam Gaming Mode

1. Switch Steam Deck to **Desktop Mode**.
2. Open **Steam** → **Games** → **Add a Non-Steam Game to My Library…**
3. Select **Dropout Big Picture** (for Flatpak: runs `flatpak run uk.johnperry.dropout-big-picture`) or browse to the AppImage in `~/Applications/`.
4. Right-click the entry → **Properties**:
   - **Shortcut Name:** `Dropout Big Picture`
   - **Launch Options:** `--fullscreen`
   - **Compatibility:** Leave unchecked (runs natively on Linux, no Proton needed).
   - **Controller:** Enable Steam Input with **Gamepad with Joystick Trackpad**.
5. Optional: Apply Dropout capsule, hero, and logo artwork from `Dropout-Big-Picture-SteamOS-Artwork.zip` in Releases (or SteamGridDB).
6. Return to **Gaming Mode** and launch **Dropout Big Picture** directly into 10-foot Big Picture mode.
