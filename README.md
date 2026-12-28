# Dropout Big Picture

[![AI Usage: Significant](https://img.shields.io/badge/AI%20Usage-Significant-orange?style=flat-square)](#ai-usage-disclosure)

Unofficial 10-foot TV & SteamOS Big Picture frontend for [Dropout.tv](https://www.dropout.tv/). Authenticates with your official Dropout subscription and plays via Dropout's official Vimeo OTT player (castLabs Electron + Widevine DRM)—no piracy or DRM bypass.

## Steam Deck / SteamOS Setup

### Flatpak *(recommended)*

1. **Install** in **Desktop Mode → Konsole**:
   ```bash
   flatpak remote-add --user --if-not-exists dropout-big-picture https://flatpak.johnperry.uk/dropout-big-picture.flatpakrepo
   flatpak install --user dropout-big-picture uk.johnperry.dropout-big-picture
   ```
2. **Update later:**
   ```bash
   flatpak update
   ```
   *(Updates also appear in **Discover**. Alternatively, download the `.flatpak` bundle from [Releases](https://github.com/johntperry/dropout_big_picture/releases) and run `flatpak install --user ~/Downloads/Dropout-Big-Picture-*.flatpak`.)*

### AppImage *(alternative)*

1. **Download** the latest `Dropout-Big-Picture-*.AppImage` from [Releases](https://github.com/johntperry/dropout_big_picture/releases) in **Desktop Mode**, move it to `~/Applications/`, and make it executable:
   ```bash
   mkdir -p ~/Applications
   mv ~/Downloads/Dropout-Big-Picture-*.AppImage ~/Applications/
   chmod +x ~/Applications/Dropout-Big-Picture-*.AppImage
   ```

### First Launch & Steam Gaming Mode

1. **First launch (Desktop Mode):** Run the app once to download Widevine CDM and sign in to Dropout.tv.
2. **Add to Steam:**
   - **Steam → Games → Add a Non-Steam Game…** and select **Dropout Big Picture** (or browse to `~/Applications/*.AppImage`).
   - Right-click the shortcut → **Properties** → append `--fullscreen` to **Launch Options** and leave **Compatibility** unchecked.
   - *(Optional)* Apply the custom Hero, Logo, Cover, and Icon from `Dropout-Big-Picture-SteamOS-Artwork.zip` in [Releases](https://github.com/johntperry/dropout_big_picture/releases).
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

See [docs/steamos-integration.md](docs/steamos-integration.md) for architecture details and [docs/flatpak-cloudflare-r2.md](docs/flatpak-cloudflare-r2.md) for Flatpak hosting via Cloudflare R2.

## License

[MIT](./LICENSE) — John Perry. Unofficial project, not affiliated with Dropout.

## AI Usage Disclosure

- **Overall level:** `Significant`
- **Notes:** AI was used heavily across code, UI, tests, packaging, and documentation while the author directed design, features, and Steam Deck/desktop verification.

| Area | Level | Notes |
| --- | --- | --- |
| Core code | `Significant` | React/TypeScript app, gamepad/keyboard input manager, and Electron Dropout.tv/Vimeo OTT backend |
| Tests & boilerplate | `Significant` | Bun unit test suites, Electron build configs, and GitHub Actions AppImage & Flatpak release workflow |
| UI & assets | `Significant` | 10-foot Leanback CSS/HUD, preview SVG artwork generator, and sized SteamOS artwork pack |
| Docs & prose | `Significant` | `README.md`, SteamOS integration guide, and handoff docs |
