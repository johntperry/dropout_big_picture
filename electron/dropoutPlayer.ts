import type { BrowserWindow, WebContents, WebFrameMain } from 'electron';
import type {
  LivePlayerState,
  PlayerBridgeCommand,
} from '../src/adapters/bridge-types';
import type { CaptionSize } from '../src/types/catalog';

const CHROME_HIDE_CSS = `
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
  .vhx-overlay,
  .player-controls,
  [data-testid="up-next-overlay"] {
    opacity: 0 !important;
    pointer-events: none !important;
    visibility: hidden !important;
  }
  html, body, #app, .vp-video-wrapper, .vp-telecine, video {
    background: #000 !important;
    cursor: none !important;
  }
`;

const CAPTION_SIZE_SCALE: Record<CaptionSize, string> = {
  small: '0.85',
  medium: '1',
  large: '1.25',
  xlarge: '1.55',
};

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
  private captionCssKey: string | null = null;
  private lastEmittedJson = '';
  private attachedAt = 0;

  constructor(getMainWindow: () => BrowserWindow | null) {
    this.getMainWindow = getMainWindow;
  }

  attachWebContents(contents: WebContents): void {
    this.detach();
    this.playerContents = contents;
    this.attachedAt = Date.now();
    this.lastEmittedJson = '';
    this.captionCssKey = null;

    const injectChromeHide = () => {
      if (contents.isDestroyed()) return;
      void contents.insertCSS(CHROME_HIDE_CSS).catch(() => {});
      void this.applyCaptionSizeCss(contents, this.captionSize);
    };

    contents.on('dom-ready', injectChromeHide);
    contents.on('did-finish-load', injectChromeHide);
    contents.on('did-frame-finish-load', injectChromeHide);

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
    this.captionCssKey = null;
    this.lastEmittedJson = '';
  }

  private async applyCaptionSizeCss(
    contents: WebContents,
    size: CaptionSize
  ): Promise<void> {
    if (contents.isDestroyed()) return;
    if (this.captionCssKey) {
      await contents.removeInsertedCSS(this.captionCssKey).catch(() => {});
      this.captionCssKey = null;
    }
    const scale = CAPTION_SIZE_SCALE[size] ?? '1';
    const css = `
      .vp-captions, .vp-captions span, video::cue {
        font-size: calc(100% * ${scale}) !important;
      }
    `;
    try {
      this.captionCssKey = await contents.insertCSS(css);
    } catch {
      // Ignore if frame not ready
    }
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

    const { telemetry } = found;
    const state: LivePlayerState = {
      ready: telemetry.ready,
      isPlaying: telemetry.isPlaying,
      buffering: telemetry.buffering,
      currentTime: telemetry.currentTime,
      duration: telemetry.duration,
      ended: telemetry.ended,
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
      await this.applyCaptionSizeCss(contents, command.size);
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
