import type { BrowserWindow, WebContents, WebFrameMain } from 'electron';
import type {
  LivePlayerState,
  PlayerBridgeCommand,
} from '../src/adapters/bridge-types';
import type { CaptionSize } from '../src/types/catalog';

const CHROME_HIDE_STYLE_ID = 'dbp-vimeo-chrome-hide';
const CAPTION_STYLE_ID = 'dbp-vimeo-caption-style';

const CAPTION_SIZE_SCALE: Record<CaptionSize, string> = {
  small: '0.85',
  medium: '1',
  large: '1.25',
  xlarge: '1.55',
};

export function buildPlayerChromeHideCss(): string {
  return `
    .vp-controls-wrapper,
    .vp-controls,
    .vp-sidedock,
    .vp-title,
    .vp-outro,
    .vp-prefs,
    .vp-big-play-button,
    .vp-overlay-logo,
    .vp-overlay-cell,
    .vp-spinner-wrapper,
    .vp-badge,
    .vp-preview,
    .vp-placeholder,
    .vp-alert,
    .vhx-overlay,
    .player-controls,
    [data-testid="up-next-overlay"],
    [data-play-button],
    [data-control-bar],
    [data-controls],
    [class*="PlayButton_module"],
    [class*="ControlBar_module"],
    [class*="Controls_module"],
    [class*="PlayerControls_module"],
    [class*="SideDock_module"],
    [class*="Title_module"],
    [class*="Outro_module"],
    [class*="Prefs_module"],
    [class*="Menu_module"],
    [class*="Tooltip_module"],
    [class*="ProgressBar_module"],
    [class*="VolumeControl_module"],
    [class*="Watermark_module"],
    [class*="Logo_module"],
    [class*="Badge_module"],
    [class*="Spinner_module"],
    [class*="PlayButton"],
    [class*="ControlBar"],
    [class*="BottomControls"],
    button:not([class*="caption" i]),
    [role="button"]:not([class*="caption" i]),
    [role="toolbar"],
    [role="slider"],
    [role="menu"] {
      display: none !important;
      opacity: 0 !important;
      pointer-events: none !important;
      visibility: hidden !important;
    }
    html, body, #app, .vp-video-wrapper, .vp-telecine, video {
      background: #000 !important;
      cursor: none !important;
    }
  `;
}

export function buildPlayerCaptionCss(
  size: CaptionSize,
  hudVisible: boolean
): string {
  const scale = CAPTION_SIZE_SCALE[size] ?? '1';
  const liftOffset = hudVisible ? 'calc(-1 * clamp(140px, 18vh, 198px))' : '0px';

  return `
    .vp-captions,
    .vp-captions-wrapper,
    [class*="Captions_module"],
    [class*="captions_module"],
    [class*="CaptionsDisplay"],
    [class*="TextTrackDisplay"],
    [data-testid*="caption"] {
      visibility: visible !important;
      opacity: 1 !important;
      transition: translate 260ms cubic-bezier(0.22, 1, 0.36, 1) !important;
      translate: 0 ${liftOffset} !important;
    }
    .vp-captions,
    .vp-captions span,
    .vp-captions-wrapper span,
    [class*="Captions_module"] span,
    [class*="captions_module"] span,
    [class*="CaptionsDisplay"] span,
    video::cue {
      font-size: calc(100% * ${scale}) !important;
    }
    video::-webkit-media-text-track-container {
      transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1) !important;
      transform: translateY(${liftOffset}) !important;
    }
  `;
}

const CHROME_HIDE_CSS = buildPlayerChromeHideCss();

const ALLOWED_PLAYER_HOSTS = new Set([
  'embed.vhx.tv',
  'watch.dropout.tv',
  'player.vimeo.com',
]);

export function isAllowedPlayerEmbedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && ALLOWED_PLAYER_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

interface RawVideoTelemetry {
  found: boolean;
  ready: boolean;
  isPlaying: boolean;
  buffering: boolean;
  currentTime: number;
  duration: number;
  ended: boolean;
  volume: number;
  muted: boolean;
  captionsAvailable: string[];
  activeCaption: string | null;
  error: string | null;
}

const PROBE_VIDEO_SCRIPT = `(() => {
  const video = document.querySelector('video');
  if (!video) {
    const bodyText = (document.body?.innerText || '').trim();
    const lower = bodyText.toLowerCase();
    let error = null;
    if (lower.includes('sign in') || lower.includes('subscribe') || lower.includes('purchase') || lower.includes('not available')) {
      error = 'Sign in with an active Dropout.tv subscription to watch this episode.';
    } else if (lower.includes('error') || lower.includes('cannot be played') || lower.includes('drm')) {
      error = bodyText.slice(0, 140) || 'Unable to play video stream.';
    }
    return {
      found: false,
      ready: false,
      isPlaying: false,
      buffering: false,
      currentTime: 0,
      duration: 0,
      ended: false,
      volume: 1,
      muted: false,
      captionsAvailable: [],
      activeCaption: null,
      error,
    };
  }

  const tracks = Array.from(video.textTracks || []).filter(
    (t) => t.kind === 'subtitles' || t.kind === 'captions'
  );
  const captionsAvailable = tracks
    .map((t) => (t.label || t.language || '').trim())
    .filter(Boolean);
  const showing = tracks.find((t) => t.mode === 'showing');
  const activeCaption = showing ? (showing.label || showing.language || null) : null;
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
  const currentTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
  const volume = Number.isFinite(video.volume) ? Math.max(0, Math.min(1, video.volume)) : 1;
  const muted = Boolean(video.muted);

  let error = video.error ? ('Playback error (' + video.error.code + ')') : null;
  if (!error && video.readyState === 0 && duration === 0) {
    const errEl = document.querySelector('.vp-error, .vp-alert, [data-testid="error-overlay"]');
    const errText = (errEl?.textContent || '').trim();
    if (errText) {
      error = errText.slice(0, 160);
    }
  }

  return {
    found: true,
    ready: video.readyState >= 1 || duration > 0,
    isPlaying: !video.paused && !video.ended,
    buffering: !video.paused && !video.ended && video.readyState < 3,
    currentTime,
    duration,
    ended: Boolean(video.ended),
    volume,
    muted,
    captionsAvailable,
    activeCaption,
    error,
  };
})()`;

export class DropoutPlayerController {
  private readonly getMainWindow: () => BrowserWindow | null;
  private playerContents: WebContents | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private captionSize: CaptionSize = 'medium';
  private hudVisible = true;
  private lastEmittedJson = '';
  private attachedAt = 0;
  private injectedFrameSignatures = new Map<number, string>();

  constructor(getMainWindow: () => BrowserWindow | null) {
    this.getMainWindow = getMainWindow;
  }

  attachWebContents(contents: WebContents): void {
    this.detach();
    this.playerContents = contents;
    this.attachedAt = Date.now();
    this.lastEmittedJson = '';
    this.injectedFrameSignatures.clear();

    const injectAllStyles = () => {
      if (contents.isDestroyed()) return;
      void contents.insertCSS(CHROME_HIDE_CSS).catch(() => {});
      void this.syncStylesAcrossFrames(contents);
    };

    contents.on('dom-ready', injectAllStyles);
    contents.on('did-finish-load', injectAllStyles);
    contents.on('did-frame-finish-load', injectAllStyles);

    contents.on('destroyed', () => {
      if (this.playerContents === contents) {
        this.detach();
      }
    });

    this.pollTimer = setInterval(() => {
      void this.pollTelemetry();
    }, 350);
  }

  detach(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.playerContents = null;
    this.lastEmittedJson = '';
    this.injectedFrameSignatures.clear();
  }

  private getStyleSignature(): string {
    return `${this.captionSize}:${this.hudVisible ? '1' : '0'}`;
  }

  private async upsertStyleInFrame(
    frame: WebFrameMain,
    styleId: string,
    css: string
  ): Promise<boolean> {
    const idJson = JSON.stringify(styleId);
    const cssJson = JSON.stringify(css);
    try {
      const ok = await frame.executeJavaScript(
        `(() => {
          const root = document.head || document.documentElement;
          if (!root) return false;
          const id = ${idJson};
          const css = ${cssJson};
          let el = document.getElementById(id);
          if (!el) {
            el = document.createElement('style');
            el.id = id;
            root.appendChild(el);
          }
          if (el.textContent !== css) {
            el.textContent = css;
          }
          return true;
        })()`,
        true
      );
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  private async syncStylesAcrossFrames(contents: WebContents): Promise<void> {
    if (contents.isDestroyed()) return;
    const frames = this.getCandidateFrames(contents);
    const signature = this.getStyleSignature();
    const captionCss = buildPlayerCaptionCss(this.captionSize, this.hudVisible);

    await Promise.all(
      frames.map(async (frame) => {
        const chromeOk = await this.upsertStyleInFrame(
          frame,
          CHROME_HIDE_STYLE_ID,
          CHROME_HIDE_CSS
        );
        const captionOk = await this.upsertStyleInFrame(
          frame,
          CAPTION_STYLE_ID,
          captionCss
        );
        if (chromeOk && captionOk) {
          this.injectedFrameSignatures.set(frame.routingId, signature);
        }
      })
    );
  }

  private getCandidateFrames(contents: WebContents): WebFrameMain[] {
    try {
      const main = contents.mainFrame;
      if (!main) return [];
      return main.framesInSubtree;
    } catch {
      return [];
    }
  }

  private async findVideoFrame(
    contents: WebContents
  ): Promise<{ frame: WebFrameMain; telemetry: RawVideoTelemetry } | null> {
    const frames = this.getCandidateFrames(contents);
    let fallbackError: RawVideoTelemetry | null = null;

    for (const frame of frames) {
      try {
        const result = (await frame.executeJavaScript(
          PROBE_VIDEO_SCRIPT,
          true
        )) as RawVideoTelemetry | null;
        if (!result) continue;
        if (result.found) {
          return { frame, telemetry: result };
        }
        if (result.error && !fallbackError) {
          fallbackError = result;
        }
      } catch {
        // Skip detached or cross-lifecycle frame
      }
    }

    if (fallbackError && Date.now() - this.attachedAt > 2500 && frames[0]) {
      return { frame: frames[0], telemetry: fallbackError };
    }

    return null;
  }

  private async pollTelemetry(): Promise<void> {
    const contents = this.playerContents;
    const win = this.getMainWindow();
    if (!contents || contents.isDestroyed() || !win || win.isDestroyed()) {
      return;
    }

    const found = await this.findVideoFrame(contents);
    if (!found) return;

    const { frame, telemetry } = found;

    // Ensure late-attached or dynamically loaded child frames always receive chrome-hide & caption styles
    const expectedSig = this.getStyleSignature();
    if (this.injectedFrameSignatures.get(frame.routingId) !== expectedSig) {
      void this.syncStylesAcrossFrames(contents);
    }

    const state: LivePlayerState = {
      ready: telemetry.ready,
      isPlaying: telemetry.isPlaying,
      buffering: telemetry.buffering,
      currentTime: telemetry.currentTime,
      duration: telemetry.duration,
      ended: telemetry.ended,
      volume: telemetry.volume,
      muted: telemetry.muted,
      captionsAvailable: telemetry.captionsAvailable,
      activeCaption: telemetry.activeCaption,
      error: telemetry.error,
    };

    const json = JSON.stringify(state);
    if (json !== this.lastEmittedJson) {
      this.lastEmittedJson = json;
      win.webContents.send('dropout:player:state', state);
    }
  }

  async sendCommand(command: PlayerBridgeCommand): Promise<void> {
    const contents = this.playerContents;
    if (!contents || contents.isDestroyed()) return;

    if (command.type === 'setCaptionSize') {
      this.captionSize = command.size;
      await this.syncStylesAcrossFrames(contents);
      return;
    }

    if (command.type === 'setHudVisible') {
      this.hudVisible = Boolean(command.visible);
      await this.syncStylesAcrossFrames(contents);
      return;
    }

    const found = await this.findVideoFrame(contents);
    if (!found) return;

    const { frame } = found;

    switch (command.type) {
      case 'play':
        await frame
          .executeJavaScript(
            `(() => {
              const v = document.querySelector('video');
              if (v) { v.play().catch(() => {}); }
            })()`,
            true
          )
          .catch(() => {});
        break;

      case 'pause':
        await frame
          .executeJavaScript(
            `(() => {
              const v = document.querySelector('video');
              if (v) { v.pause(); }
            })()`,
            true
          )
          .catch(() => {});
        break;

      case 'seekRelative': {
        const delta = Number(command.deltaSeconds) || 0;
        await frame
          .executeJavaScript(
            `(() => {
              const v = document.querySelector('video');
              if (!v) return;
              const max = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Infinity;
              v.currentTime = Math.max(0, Math.min(max, (v.currentTime || 0) + ${delta}));
            })()`,
            true
          )
          .catch(() => {});
        break;
      }

      case 'seekTo': {
        const target = Math.max(0, Number(command.seconds) || 0);
        await frame
          .executeJavaScript(
            `(() => {
              const v = document.querySelector('video');
              if (!v) return;
              const max = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Infinity;
              v.currentTime = Math.max(0, Math.min(max, ${target}));
            })()`,
            true
          )
          .catch(() => {});
        break;
      }

      case 'setVolume': {
        const vol = Math.max(0, Math.min(1, Number(command.volume)));
        if (Number.isFinite(vol)) {
          await frame
            .executeJavaScript(
              `(() => {
                const v = document.querySelector('video');
                if (!v) return;
                v.volume = ${vol};
              })()`,
              true
            )
            .catch(() => {});
        }
        break;
      }

      case 'setMuted': {
        const muted = Boolean(command.muted);
        await frame
          .executeJavaScript(
            `(() => {
              const v = document.querySelector('video');
              if (!v) return;
              v.muted = ${muted};
            })()`,
            true
          )
          .catch(() => {});
        break;
      }

      case 'setCaptions': {
        const langJson = JSON.stringify(command.language);
        await frame
          .executeJavaScript(
            `(() => {
              const v = document.querySelector('video');
              if (!v) return;
              const target = ${langJson};
              const targetLower = typeof target === 'string' ? target.toLowerCase() : null;
              const tracks = Array.from(v.textTracks || []).filter(
                (t) => t.kind === 'subtitles' || t.kind === 'captions'
              );
              let matched = false;
              for (const t of tracks) {
                const label = (t.label || '').toLowerCase();
                const lang = (t.language || '').toLowerCase();
                if (!targetLower) {
                  t.mode = 'disabled';
                } else if (!matched && (label === targetLower || lang === targetLower || label.includes(targetLower) || targetLower.includes(lang))) {
                  t.mode = 'showing';
                  matched = true;
                } else {
                  t.mode = 'disabled';
                }
              }
              if (targetLower && !matched && tracks[0]) {
                tracks[0].mode = 'showing';
              }
            })()`,
            true
          )
          .catch(() => {});
        break;
      }

      case 'setQuality': {
        const qJson = JSON.stringify(command.quality);
        await frame
          .executeJavaScript(
            `(() => {
              try {
                const raw = localStorage.getItem('vimeo-ott-player-settings');
                const parsed = raw ? JSON.parse(raw) : {};
                const q = String(${qJson}).toLowerCase();
                parsed.quality = q.startsWith('auto') ? 'auto' : q;
                localStorage.setItem('vimeo-ott-player-settings', JSON.stringify(parsed));
              } catch {}
            })()`,
            true
          )
          .catch(() => {});
        break;
      }
    }

    // Emit updated telemetry promptly after command
    await this.pollTelemetry();
  }
}
