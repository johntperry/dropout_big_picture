export type ContentCategory =
  | 'game-show'
  | 'improv'
  | 'actual-play'
  | 'talk-show'
  | 'comedy'
  | 'cooking';

export interface Episode {
  id: string;
  seriesSlug: string;
  seriesTitle: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  description: string;
  durationSeconds: number;
  watchedSeconds: number;
  releaseDate: string;
  thumbnailUrl: string;
  /** Official Dropout.tv episode URL (used by Electron/Vimeo OTT player bridge) */
  dropoutUrl: string;
  isNew?: boolean;
  contentRating?: string;
}

export interface Season {
  number: number;
  title: string;
  year: number;
  episodes: Episode[];
}

export interface Series {
  slug: string;
  title: string;
  tagline: string;
  description: string;
  category: ContentCategory;
  categoryLabel: string;
  accentColor: string;
  secondaryColor: string;
  yearRange: string;
  seasonCount: number;
  episodeCount: number;
  posterUrl: string;
  backdropUrl: string;
  badge?: string;
  cast?: string[];
  seasons: Season[];
}

export type ShelfCardType = 'series' | 'episode';

export interface ShelfItem {
  id: string;
  type: ShelfCardType;
  seriesSlug: string;
  title: string;
  subtitle: string;
  meta: string;
  imageUrl: string;
  backdropUrl: string;
  accentColor: string;
  badge?: string;
  progressPercent?: number;
  remainingLabel?: string;
  episode?: Episode;
  series?: Series;
}

export interface Shelf {
  id: string;
  title: string;
  subtitle?: string;
  cardAspect: 'landscape' | 'poster';
  items: ShelfItem[];
}

export interface AuthSession {
  authenticated: boolean;
  mode: 'mock' | 'live';
  email: string | null;
  displayName: string | null;
  subscriptionStatus: 'active' | 'expired' | 'signed-out';
}

export interface PlaybackSource {
  episode: Episode;
  series: Series;
  embedUrl: string;
  captionsAvailable: string[];
  qualities: string[];
  resumeSeconds: number;
  previousEpisode?: Episode | null;
  nextEpisode: Episode | null;
}

export interface SearchResults {
  query: string;
  series: Series[];
  episodes: Episode[];
}

export type NavSection =
  | 'search'
  | 'home'
  | 'series'
  | 'continue'
  | 'mylist'
  | 'settings'
  | 'exit';

export type ResolvedDisplayScale = 'handheld' | 'tv' | 'compact';

export type DisplayScale = 'auto' | ResolvedDisplayScale;

export type GlyphStyle = 'steamdeck' | 'xbox' | 'playstation' | 'keyboard';

export type CaptionSize = 'small' | 'medium' | 'large' | 'xlarge';

export interface AppSettings {
  displayScale: DisplayScale;
  glyphStyle: GlyphStyle;
  autoplayNext: boolean;
  captionsDefault: boolean;
  captionSize: CaptionSize;
  reducedMotion: boolean;
}
