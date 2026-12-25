import type {
  AuthSession,
  Episode,
  PlaybackSource,
  SearchResults,
  Series,
  Shelf,
} from '@/types/catalog';
import type { DropoutElectronBridge } from './bridge-types';
import type { DropoutProvider } from './types';

function resolveBridge(bridge?: DropoutElectronBridge): DropoutElectronBridge {
  if (bridge) {
    return bridge;
  }
  if (typeof window !== 'undefined' && window.dropoutBridge) {
    return window.dropoutBridge;
  }
  throw new Error(
    'ElectronBridgeProvider requires window.dropoutBridge to be injected by the Electron preload script.'
  );
}

export class ElectronBridgeProvider implements DropoutProvider {
  readonly id = 'electron' as const;
  readonly label: string;

  private readonly bridge: DropoutElectronBridge;

  constructor(bridge?: DropoutElectronBridge) {
    this.bridge = resolveBridge(bridge);
    this.label = `Dropout.tv (${this.bridge.platform})`;
  }

  getAuthSession(): Promise<AuthSession> {
    return this.bridge.auth.getSession();
  }

  async requestMagicLinkSignIn(email: string): Promise<{ ok: boolean; message: string }> {
    try {
      const session = await this.bridge.auth.openSignInFlow(email.trim() || undefined);
      if (session.authenticated) {
        return {
          ok: true,
          message: session.email
            ? `Signed in to Dropout as ${session.email}.`
            : 'Signed in to Dropout.',
        };
      }
      return {
        ok: false,
        message: 'Sign-in was cancelled or did not complete. Please try again.',
      };
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unexpected authentication error.';
      return {
        ok: false,
        message: detail,
      };
    }
  }

  signOut(): Promise<AuthSession> {
    return this.bridge.auth.signOut();
  }

  getFeaturedSeries(): Promise<Series> {
    return this.bridge.catalog.getFeaturedSeries();
  }

  getHomeShelves(): Promise<Shelf[]> {
    return this.bridge.catalog.getHomeShelves();
  }

  getAllSeries(): Promise<Series[]> {
    return this.bridge.catalog.getAllSeries();
  }

  getSeriesBySlug(slug: string): Promise<Series | null> {
    return this.bridge.catalog.getSeriesBySlug(slug);
  }

  getContinueWatching(): Promise<Episode[]> {
    return this.bridge.catalog.getContinueWatching();
  }

  getMyListSlugs(): Promise<string[]> {
    return this.bridge.catalog.getMyListSlugs();
  }

  toggleMyList(seriesSlug: string): Promise<string[]> {
    return this.bridge.catalog.toggleMyList(seriesSlug);
  }

  search(query: string): Promise<SearchResults> {
    return this.bridge.catalog.search(query);
  }

  getPlaybackSource(episodeId: string): Promise<PlaybackSource | null> {
    return this.bridge.player.getPlaybackSource(episodeId);
  }

  saveWatchProgress(episodeId: string, watchedSeconds: number): Promise<void> {
    return this.bridge.player.saveWatchProgress(episodeId, watchedSeconds);
  }
}
