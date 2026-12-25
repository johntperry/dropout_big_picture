import type {
  AuthSession,
  Episode,
  PlaybackSource,
  SearchResults,
  Series,
  Shelf,
} from '@/types/catalog';

/**
 * Core data & playback contract for Dropout Big Picture.
 *
 * The UI depends exclusively on this interface, allowing seamless swapping
 * between MockDropoutProvider (dev/preview/tests) and ElectronBridgeProvider
 * (live Dropout.tv authenticated session + official Vimeo OTT player).
 */
export interface DropoutProvider {
  readonly id: 'mock' | 'electron';
  readonly label: string;

  getAuthSession(): Promise<AuthSession>;
  requestMagicLinkSignIn(email: string): Promise<{ ok: boolean; message: string }>;
  signOut(): Promise<AuthSession>;

  getFeaturedSeries(): Promise<Series>;
  getHomeShelves(): Promise<Shelf[]>;
  getAllSeries(): Promise<Series[]>;
  getSeriesBySlug(slug: string): Promise<Series | null>;
  getContinueWatching(): Promise<Episode[]>;

  getMyListSlugs(): Promise<string[]>;
  toggleMyList(seriesSlug: string): Promise<string[]>;

  search(query: string): Promise<SearchResults>;

  getPlaybackSource(episodeId: string): Promise<PlaybackSource | null>;
  saveWatchProgress(episodeId: string, watchedSeconds: number): Promise<void>;
}
