import type {
  AuthSession,
  CaptionSize,
  Episode,
  PlaybackSource,
  SearchResults,
  Series,
  Shelf,
} from '@/types/catalog';

export interface LivePlayerState {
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

export type PlayerBridgeCommand =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'seekRelative'; deltaSeconds: number }
  | { type: 'seekTo'; seconds: number }
  | { type: 'setCaptions'; language: string | null }
  | { type: 'setCaptionSize'; size: CaptionSize }
  | { type: 'setQuality'; quality: string }
  | { type: 'setVolume'; volume: number }
  | { type: 'setMuted'; muted: boolean }
  | { type: 'setHudVisible'; visible: boolean };

/**
 * IPC bridge contract exposed on `window.dropoutBridge` by Electron's preload script
 * (castLabs Electron for Content Security + SteamOS Gamescope shell).
 *
 * None of these methods bypass DRM or scrape unauthorized streams: playback is
 * delegated to an authenticated official Dropout.tv / Vimeo OTT embedded player.
 */
export interface DropoutElectronBridge {
  readonly platform: 'steamos' | 'linux' | 'windows' | 'macos';
  readonly version: string;

  auth: {
    getSession(): Promise<AuthSession>;
    openSignInFlow(email?: string): Promise<AuthSession>;
    signOut(): Promise<AuthSession>;
  };

  catalog: {
    getFeaturedSeries(): Promise<Series>;
    getHomeShelves(): Promise<Shelf[]>;
    getAllSeries(): Promise<Series[]>;
    getSeriesBySlug(slug: string): Promise<Series | null>;
    getContinueWatching(): Promise<Episode[]>;
    getMyListSlugs(): Promise<string[]>;
    toggleMyList(seriesSlug: string): Promise<string[]>;
    search(query: string): Promise<SearchResults>;
  };

  player: {
    getPlaybackSource(episodeId: string): Promise<PlaybackSource | null>;
    saveWatchProgress(episodeId: string, watchedSeconds: number): Promise<void>;
    sendCommand(command: PlayerBridgeCommand): Promise<void>;
    onStateChange?(listener: (state: LivePlayerState) => void): () => void;
    notifyClosed?(): Promise<void>;
  };

  app: {
    reload(): void;
    quit(): void;
    toggleFullscreen(): Promise<boolean>;
    openSteamKeyboard?(initialText?: string): Promise<string | null>;
  };
}

export interface DropoutShellBridge {
  readonly platform: 'steamos' | 'linux' | 'windows' | 'macos';
  readonly version: string;
  reload(): void;
  quit(): void;
  toggleFullscreen(): Promise<boolean>;
  openSteamKeyboard?(initialText?: string): Promise<string | null>;
}

declare global {
  interface Window {
    dropoutBridge?: DropoutElectronBridge;
    dropoutShell?: DropoutShellBridge;
  }
}
