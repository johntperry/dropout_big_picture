# Dropout Big Picture

[![AI Usage: Significant](https://img.shields.io/badge/AI%20Usage-Significant-orange?style=flat-square)](#ai-usage-disclosure)

Unofficial 10-foot TV & SteamOS Big Picture frontend for [Dropout.tv](https://www.dropout.tv/). Authenticates with your official Dropout subscription and plays via Dropout's official Vimeo OTT player (castLabs Electron + Widevine DRM)—no piracy or DRM bypass.

## Steam Deck / SteamOS Setup

1. **Download** the latest `Dropout-Big-Picture-*.AppImage` (and optional `Dropout-Big-Picture-SteamOS-Artwork.zip`) from [Releases](https://github.com/johntperry/dropout_big_picture/releases) in **Desktop Mode**.
2. **Move to `~/Applications/`** so SteamOS updates do not wipe it:
   ```bash
   mkdir -p ~/Applications
   mv ~/Downloads/Dropout-Big-Picture-*.AppImage ~/Applications/
   ```
3. **Make executable:**
   - **GUI:** Right-click the `.AppImage` → **Properties** → **Permissions** → check **Is executable**.
   - **Terminal:** `chmod +x ~/Applications/Dropout-Big-Picture-*.AppImage`
4. **First launch (Desktop Mode):** Run the AppImage once to download Widevine CDM and sign in to Dropout.tv.
5. **Add to Steam:**
   - **Steam → Games → Add a Non-Steam Game… → Browse…** *(All Files)* → select the AppImage in `~/Applications/`.
   - Right-click the shortcut → **Properties** → set **Launch Options** to `--fullscreen` and leave **Compatibility** unchecked.
   - *(Optional)* Apply the custom Hero, Logo, Cover, and Icon from `Dropout-Big-Picture-SteamOS-Artwork.zip`.
   - Switch to **Gaming Mode** and use the **Gamepad with Joystick Trackpad** controller layout.

## Controls

| Action | Gamepad | Keyboard |
| --- | --- | --- |
| Navigate | D-Pad / Left Stick | Arrows / WASD |
| Select / Play-Pause | `A` / `✕` | `Enter` / `Space` |
| Back / Left Bar *(again to Exit)* / Exit Player | `B` / `○` | `Esc` / `Backspace` |
| Search / My List & Captions | `X` / `Y` (`□` / `△`) | `/` / `Y` |
| Switch Season / Prev & Next Episode | `L1` / `R1` (`LB` / `RB`) | `[` / `]` |
| Seek ±10s *(hold to pan)* | `L2` / `R2` (`LT` / `RT`) | `J` / `L` |
| Volume Down / Up *(in player)* | `View` / `☰` (`Share` / `Options`) | `-` / `=` |
| Quick Settings *(outside player)* | `☰` / `Menu` | `M` |

## Development

```bash
bun install
bun run dev             # Browser preview (mock catalog)
bun run start:electron  # Live Electron app
bun test                # Unit tests
bun run dist:appimage   # Build Linux AppImage
```

See [docs/steamos-integration.md](docs/steamos-integration.md) for architecture details.

## AI Usage Disclosure

- **Overall level:** `Significant`
- **Notes:** AI was used heavily across code, UI, tests, packaging, and documentation while the author directed design, features, and Steam Deck/desktop verification.

| Area | Level | Notes |
| --- | --- | --- |
| Core code | `Significant` | React/TypeScript app, gamepad/keyboard input manager, and Electron Dropout.tv/Vimeo OTT backend |
| Tests & boilerplate | `Significant` | Bun unit test suites, Electron build configs, and GitHub Actions AppImage release workflow |
| UI & assets | `Significant` | 10-foot Leanback CSS/HUD, preview SVG artwork generator, and sized SteamOS artwork pack |
| Docs & prose | `Significant` | `README.md`, SteamOS integration guide, and handoff docs |

## License

[MIT](./LICENSE) — John Perry. Unofficial project, not affiliated with Dropout.
