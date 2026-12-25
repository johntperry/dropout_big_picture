# Dropout Big Picture

- **Author:** John Perry (Churchill College)
- **Stack:** TypeScript · React 19 · Vite · Bun (Electron / SteamOS Game Mode ready)

## Overview

**Dropout Big Picture** is a lightweight, maintainable 10-foot TV and console frontend designed to wrap [Dropout](https://www.dropout.tv/) in a controller-first experience inspired by **YouTube Leanback** and **Dropout**'s bold visual identity—built to drop straight into **Electron (castLabs ECS)** and **SteamOS Game Mode** (like [VacuumTube](https://github.com/shy1132/VacuumTube) / [decktube](https://github.com/fletcherholt/decktube)).

This project does **not** pirate Dropout or bypass DRM. It strictly separates the 10-foot UI from the data/playback provider via `DropoutProvider` and `window.dropoutBridge`, so live mode authenticates against the user's own official Dropout.tv subscription and mounts Dropout's official Vimeo OTT player.

## Quick Start

Install dependencies (using [Bun](https://bun.sh/)):

```bash
bun install
```

Run the development preview (uses `MockDropoutProvider` when outside Electron):

```bash
bun run dev
```

Typecheck, test, and build:

```bash
bun run typecheck
bun test
bun run build
```

## Controls (Gamepad & Keyboard)

| Action | Steam Deck / Xbox | PlayStation | Keyboard |
| --- | --- | --- | --- |
| Navigate | D-Pad / Left Stick | D-Pad / Left Stick | Arrow Keys / WASD |
| Select / Play-Pause | `A` | `✕` | `Enter` / `Space` |
| Back / Exit Player | `B` | `○` | `Esc` / `Backspace` |
| Quick Search | `X` | `□` | `/` |
| Toggle My List / Captions | `Y` | `△` | `Y` |
| Switch Season / Seek ±10s | `L1` / `R1` (`LB` / `RB`) | `L1` / `R1` | `[` / `]` |
| Quick Settings Drawer | `☰` / `Menu` | `Options` | `M` |

## Project Structure

```text
dropout_big_picture/
├── src/
│   ├── adapters/         # DropoutProvider contract, MockDropoutProvider, ElectronBridgeProvider
│   ├── components/       # NavRail, HeroBanner, Shelf, MediaCard, PlayerOverlay, SettingsDrawer, OSK
│   ├── data/             # Bespoke Dropout SVG artwork generator & preview catalog
│   ├── navigation/       # Gamepad/keyboard InputManager, glyph maps, focus memory & settings hooks
│   ├── styles/           # 10-foot design tokens (handheld/TV/compact), global, shell & view CSS
│   ├── types/            # Shared catalog & navigation TypeScript contracts
│   ├── views/            # HomeView, BrowseView, MyListView, SeriesDetailView, SearchView
│   ├── App.tsx           # Top-level focus router & view orchestrator
│   └── main.tsx          # Entry point
├── tests/                # Bun unit tests (adapters & spatial navigation)
├── docs/
│   └── steamos-integration.md  # Electron (castLabs ECS) + SteamOS Game Mode integration blueprint
└── package.json
```

## SteamOS & Electron Integration

See [docs/steamos-integration.md](docs/steamos-integration.md) for wiring `window.dropoutBridge` inside castLabs Electron for Content Security (Widevine + H.264), mounting the official Vimeo OTT player inside `PlayerOverlay`, Gamescope/VA-API flags, and Non-Steam Game setup.
