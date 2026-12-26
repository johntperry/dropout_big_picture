import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type {
  ContentCategory,
  Episode,
  PlaybackSource,
  SearchResults,
  Season,
  Series,
  Shelf,
  ShelfItem,
} from '../src/types/catalog';
import {
  DEFAULT_ALL_SERIES_COLLECTION_ID,
  DROPOUT_ORIGIN,
  DropoutSessionManager,
  type VhxHubRowLink,
  parseCollectionIdFromHtml,
  parseEpisodeEmbedConfig,
} from './dropoutSession';

export interface VhxImageSet {
  small?: string;
  medium?: string;
  large?: string;
  x_large?: string;
  source?: string;
  blurred?: string;
}

export interface VhxCollectionItem {
  id: number;
  type?: string;
  name?: string;
  title?: string;
  slug?: string;
  description?: string;
  short_description?: string;
  seasons_count?: number;
  season_number?: number;
  items_count?: number;
  created_at?: string;
  updated_at?: string;
  thumbnail?: VhxImageSet;
  additional_images?: Record<string, VhxImageSet | null | undefined>;
  thumbnail_badges?: Array<{ kind?: string; text?: { default?: string } }>;
  metadata?: {
    tags?: string[] | null;
    cast?: string[] | null;
    genres?: string[] | null;
  };
  _links?: {
    self?: { href?: string };
    items?: { href?: string };
    seasons?: { href?: string };
    collection_page?: { href?: string };
  };
}

export interface VhxVideoItem {
  id: number;
  type?: string;
  name?: string;
  title?: string;
  slug?: string;
  description?: string;
  short_description?: string;
  created_at?: string;
  updated_at?: string;
  duration?: { seconds?: number; formatted?: string } | number;
  episode_number?: number;
  season_number?: number;
  is_free?: boolean;
  time?: number;
  progress?: number;
  watched_seconds?: number;
  thumbnail?: VhxImageSet;
  thumbnails?: Record<string, VhxImageSet | null | undefined>;
  tracks?: {
    subtitles?: Array<{ language?: string; label?: string }>;
  };
  metadata?: {
    series_id?: number | string;
    series_name?: string;
    season_name?: string;
    season_number?: number;
    episode_number?: number;
    series?: { id?: number | string; name?: string; slug?: string };
    season?: { number?: number; name?: string; episode_number?: number };
    release_dates?: Array<{ date?: string }>;
  };
  _links?: {
    self?: { href?: string };
    video_page?: { href?: string };
    series?: { href?: string };
    season?: { href?: string };
  };
  _embedded?: {
    subtitles?: Array<{ language?: string; label?: string }>;
    collection?: VhxCollectionItem;
    series?: VhxCollectionItem;
  };
}

interface VhxPagedResponse<T> {
  count?: number;
  total?: number;
  _links?: {
    next?: { href?: string | null };
  };
  _embedded?: {
    items?: T[];
  };
}

interface VhxSearchResultEntry {
  entity_type?: string;
  entity_id?: number;
  entity?: {
    id: number;
    name?: string;
    title?: string;
    slug?: string;
    description?: string;
    short_description?: string;
    page_url?: string;
    seasons_count?: number | null;
    items_count?: number | null;
    duration?: number | { seconds?: number } | null;
    created_at?: string;
    thumbnails?: Record<string, VhxImageSet | null | undefined>;
    thumbnail?: VhxImageSet;
    metadata?: {
      tags?: string[] | null;
      cast?: string[] | null;
      release_dates?: Array<{ date?: string }>;
      series?: { id?: number | string; name?: string; slug?: string };
      season?: { number?: number; name?: string; episode_number?: number };
    };
  };
}

interface VhxSearchResponse {
  results?: VhxSearchResultEntry[];
}

interface VhxWatchingEntry {
  video?: VhxVideoItem;
  entity?: VhxVideoItem;
  time?: number;
  position?: number;
  seconds?: number;
  progress?: number;
  collection?: VhxCollectionItem;
  series?: VhxCollectionItem;
}

interface VhxWatchingV2Response {
  items?: VhxWatchingEntry[];
  _embedded?: {
    items?: Array<VhxVideoItem & { time?: number; position?: number }>;
  };
}

export interface ProgressStore {
  get(episodeId: string): number;
  getAll(): Record<string, number>;
  set(episodeId: string, seconds: number): void;
}

export class FileProgressStore implements ProgressStore {
  private readonly filePath: string;
  private cache: Record<string, number>;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.cache = this.load();
  }

  private load(): Record<string, number> {
    try {
      const raw = readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object') {
        const clean: Record<string, number> = {};
        for (const [key, val] of Object.entries(parsed)) {
          if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
            clean[key] = Math.floor(val);
          }
        }
        return clean;
      }
    } catch {
      // Fresh store
    }
    return {};
  }

  private persist(): void {
    try {
      mkdirSync(dirname(this.filePath), { recursive: true });
      writeFileSync(this.filePath, JSON.stringify(this.cache, null, 2), 'utf-8');
    } catch {
      // Ignore non-fatal disk write error
    }
  }

  get(episodeId: string): number {
    return this.cache[episodeId] ?? 0;
  }

  getAll(): Record<string, number> {
    return { ...this.cache };
  }

  set(episodeId: string, seconds: number): void {
    const safe = Math.max(0, Math.floor(seconds));
    this.cache[episodeId] = safe;
    this.persist();
  }
}

export class MemoryProgressStore implements ProgressStore {
  private readonly map = new Map<string, number>();

  get(episodeId: string): number {
    return this.map.get(episodeId) ?? 0;
  }

  getAll(): Record<string, number> {
    return Object.fromEntries(this.map.entries());
  }

  set(episodeId: string, seconds: number): void {
    this.map.set(episodeId, Math.max(0, Math.floor(seconds)));
  }
}

const CATEGORY_LABELS: Record<ContentCategory, string> = {
  'game-show': 'Game Show',
  improv: 'Improv',
  'actual-play': 'Actual Play',
  'talk-show': 'Talk Show',
  comedy: 'Comedy',
  cooking: 'Cooking',
};

const CATEGORY_ACCENTS: Record<ContentCategory, [string, string]> = {
  'game-show': ['#FEEA3B', '#FF6B1A'],
  improv: ['#FF4D79', '#FEEA3B'],
  'actual-play': ['#9B5CFF', '#FFD166'],
  'talk-show': ['#00D4FF', '#FEEA3B'],
  cooking: ['#FF7A2F', '#FEEA3B'],
  comedy: ['#FEEA3B', '#32E875'],
};

export function extractSlugFromUrl(url?: string | null): string {
  if (!url) return '';
  try {
    const parsed = new URL(url, DROPOUT_ORIGIN);
    const segments = parsed.pathname.split('/').filter(Boolean);
    return segments[0] ?? '';
  } catch {
    return '';
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function inferContentCategory(
  title: string,
  slug: string,
  description = '',
  tags: string[] = []
): ContentCategory {
  const haystack = `${title} ${slug} ${description} ${tags.join(' ')}`.toLowerCase();

  if (
    haystack.includes('dimension 20') ||
    haystack.includes('dimension-20') ||
    haystack.includes('adventuring') ||
    haystack.includes('tabletop') ||
    haystack.includes('dungeons') ||
    haystack.includes('actual play')
  ) {
    return 'actual-play';
  }

  if (
    haystack.includes('gastronaut') ||
    haystack.includes('cooking') ||
    haystack.includes('chef') ||
    haystack.includes('culinary')
  ) {
    return 'cooking';
  }

  if (
    haystack.includes('game changer') ||
    haystack.includes('um, actually') ||
    haystack.includes('um-actually') ||
    haystack.includes('parlor room') ||
    haystack.includes('trivia') ||
    haystack.includes('game show')
  ) {
    return 'game-show';
  }

  if (
    haystack.includes('make some noise') ||
    haystack.includes('very important people') ||
    haystack.includes('play it by ear') ||
    haystack.includes('crowd control') ||
    haystack.includes('noise boys') ||
    haystack.includes('thousandaires') ||
    haystack.includes('improv')
  ) {
    return 'improv';
  }

  if (
    haystack.includes('dirty laundry') ||
    haystack.includes('smartypants') ||
    haystack.includes('presentation') ||
    haystack.includes('talk show') ||
    haystack.includes('interview') ||
    haystack.includes('monet')
  ) {
    return 'talk-show';
  }

  return 'comedy';
}

function pickImage(
  set: VhxImageSet | null | undefined,
  preferred: Array<keyof VhxImageSet> = ['large', 'medium', 'source', 'small']
): string {
  if (!set) return '';
  for (const key of preferred) {
    const url = set[key];
    if (typeof url === 'string' && url.length > 0) {
      return url;
    }
  }
  return '';
}

function parseReleaseDate(iso?: string | null): string {
  if (!iso) return '2025-01-01';
  const match = iso.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '2025-01-01';
}

function isRecentRelease(iso?: string | null): boolean {
  if (!iso) return false;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < 14 * 24 * 60 * 60 * 1000;
}

function formatDurationShort(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe < 60) return `${safe}s`;
  const hours = Math.floor(safe / 3600);
  const mins = Math.round((safe % 3600) / 60);
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${mins}m`;
}

function formatRemainingShort(
  durationSeconds: number,
  watchedSeconds: number
): string {
  const rem = Math.max(0, durationSeconds - watchedSeconds);
  if (rem <= 15) return 'Watched';
  const mins = Math.max(1, Math.ceil(rem / 60));
  return `${mins}m left`;
}

function extractYearRange(createdAt?: string, updatedAt?: string): string {
  const startYear = createdAt ? Number(createdAt.slice(0, 4)) : NaN;
  const endYear = updatedAt ? Number(updatedAt.slice(0, 4)) : NaN;
  if (Number.isFinite(startYear) && Number.isFinite(endYear)) {
    return endYear > startYear ? `${startYear}–${endYear}` : String(startYear);
  }
  if (Number.isFinite(startYear)) return String(startYear);
  return 'Dropout';
}

export function mapVhxCollectionToSeries(
  raw: VhxCollectionItem,
  seasons: Season[] = []
): Series {
  const title = (raw.title || raw.name || 'Dropout Series').trim();
  const slug =
    raw.slug?.trim() ||
    extractSlugFromUrl(raw._links?.collection_page?.href) ||
    slugify(title) ||
    String(raw.id);

  const description = (raw.description || raw.short_description || '').trim();
  const tagline = (raw.short_description || description).trim();
  const tags = raw.metadata?.tags ?? [];
  const category = inferContentCategory(title, slug, description, tags);
  const [accentColor, secondaryColor] = CATEGORY_ACCENTS[category];

  const posterUrl =
    pickImage(raw.additional_images?.aspect_ratio_2_3, ['medium', 'large', 'source']) ||
    pickImage(raw.additional_images?.aspect_ratio_2_3_featured, ['medium', 'large', 'source']) ||
    pickImage(raw.thumbnail, ['large', 'medium', 'source']);

  const backdropUrl =
    pickImage(raw.additional_images?.aspect_ratio_16_9_background, [
      'x_large',
      'large',
      'medium',
      'source',
    ]) ||
    pickImage(raw.thumbnail, ['large', 'source', 'medium']) ||
    posterUrl;

  const badge = raw.thumbnail_badges?.[0]?.text?.default;
  const totalLoadedEpisodes = seasons.reduce((sum, s) => sum + s.episodes.length, 0);
  const seasonCount = Math.max(
    seasons.length,
    raw.seasons_count ?? (raw.items_count && raw.type === 'series' ? raw.items_count : 1)
  );
  const episodeCount =
    totalLoadedEpisodes > 0 ? totalLoadedEpisodes : Math.max(0, raw.items_count ?? 0);

  return {
    slug,
    title,
    tagline,
    description,
    category,
    categoryLabel: CATEGORY_LABELS[category],
    accentColor,
    secondaryColor,
    yearRange: extractYearRange(raw.created_at, raw.updated_at),
    seasonCount,
    episodeCount,
    posterUrl,
    backdropUrl,
    badge,
    cast: raw.metadata?.cast ?? undefined,
    seasons,
  };
}

export function mapVhxVideoToEpisode(
  raw: VhxVideoItem,
  fallback?: {
    seriesSlug?: string;
    seriesTitle?: string;
    seasonNumber?: number;
    episodeNumber?: number;
    localWatchedSeconds?: number;
  }
): Episode {
  const id = String(raw.id);
  const title = (raw.title || raw.name || 'Dropout Episode').trim();
  const dropoutUrl =
    raw._links?.video_page?.href || `${DROPOUT_ORIGIN}/videos/${raw.slug || id}`;

  const seriesTitle =
    raw.metadata?.series_name ||
    raw.metadata?.series?.name ||
    raw._embedded?.series?.name ||
    fallback?.seriesTitle ||
    'Dropout';

  const seriesSlug =
    raw.metadata?.series?.slug ||
    raw._embedded?.series?.slug ||
    fallback?.seriesSlug ||
    extractSlugFromUrl(dropoutUrl) ||
    slugify(seriesTitle);

  const seasonNumber =
    raw.season_number ??
    raw.metadata?.season_number ??
    raw.metadata?.season?.number ??
    fallback?.seasonNumber ??
    1;

  const episodeNumber =
    raw.episode_number ??
    raw.metadata?.episode_number ??
    raw.metadata?.season?.episode_number ??
    fallback?.episodeNumber ??
    1;

  const durationSeconds =
    typeof raw.duration === 'number'
      ? Math.max(1, Math.round(raw.duration))
      : Math.max(1, Math.round(raw.duration?.seconds ?? 1800));

  const remoteWatched = Math.max(
    0,
    Math.floor(raw.time ?? raw.progress ?? raw.watched_seconds ?? 0)
  );
  const localWatched = Math.max(0, Math.floor(fallback?.localWatchedSeconds ?? 0));
  const watchedSeconds = Math.min(
    durationSeconds,
    Math.max(remoteWatched, localWatched)
  );

  const thumbnailUrl =
    pickImage(raw.thumbnail, ['medium', 'large', 'source']) ||
    pickImage(raw.thumbnails?.['16_9'], ['medium', 'large', 'source']);

  const releaseDate = parseReleaseDate(
    raw.metadata?.release_dates?.[0]?.date ?? raw.created_at
  );

  return {
    id,
    seriesSlug,
    seriesTitle,
    seasonNumber,
    episodeNumber,
    title,
    description: (raw.short_description || raw.description || '').trim(),
    durationSeconds,
    watchedSeconds,
    releaseDate,
    thumbnailUrl,
    dropoutUrl,
    isNew: isRecentRelease(raw.created_at),
  };
}

export function mapSearchEntityToSeries(entry: VhxSearchResultEntry): Series | null {
  const e = entry.entity;
  if (!e) return null;
  const title = (e.title || e.name || '').trim();
  if (!title) return null;
  const slug = e.slug || extractSlugFromUrl(e.page_url) || slugify(title);
  const description = (e.description || e.short_description || '').trim();
  const category = inferContentCategory(
    title,
    slug,
    description,
    e.metadata?.tags ?? []
  );
  const [accentColor, secondaryColor] = CATEGORY_ACCENTS[category];
  const posterUrl =
    pickImage(e.thumbnails?.['2_3'], ['medium', 'large', 'source']) ||
    pickImage(e.thumbnails?.['16_9'], ['large', 'medium', 'source']) ||
    pickImage(e.thumbnail, ['large', 'medium', 'source']);
  const backdropUrl =
    pickImage(e.thumbnails?.['16_9'], ['large', 'source', 'medium']) || posterUrl;

  return {
    slug,
    title,
    tagline: (e.short_description || description).trim(),
    description,
    category,
    categoryLabel: CATEGORY_LABELS[category],
    accentColor,
    secondaryColor,
    yearRange: extractYearRange(e.created_at),
    seasonCount: Math.max(1, e.seasons_count ?? 1),
    episodeCount: Math.max(0, e.items_count ?? 0),
    posterUrl,
    backdropUrl,
    cast: e.metadata?.cast ?? undefined,
    seasons: [],
  };
}

export function mapSearchEntityToEpisode(
  entry: VhxSearchResultEntry,
  localWatchedSeconds = 0
): Episode | null {
  const e = entry.entity;
  if (!e) return null;
  const title = (e.title || e.name || '').trim();
  if (!title) return null;

  const dropoutUrl = e.page_url || `${DROPOUT_ORIGIN}/videos/${e.slug || e.id}`;
  const seriesTitle = e.metadata?.series?.name || 'Dropout';
  const seriesSlug =
    e.metadata?.series?.slug ||
    extractSlugFromUrl(dropoutUrl) ||
    slugify(seriesTitle);

  const durationSeconds =
    typeof e.duration === 'number'
      ? Math.max(1, Math.round(e.duration))
      : Math.max(1, Math.round(e.duration?.seconds ?? 1800));

  const thumbnailUrl =
    pickImage(e.thumbnails?.['16_9'], ['medium', 'large', 'source']) ||
    pickImage(e.thumbnail, ['medium', 'large', 'source']);

  return {
    id: String(e.id),
    seriesSlug,
    seriesTitle,
    seasonNumber: e.metadata?.season?.number ?? 1,
    episodeNumber: e.metadata?.season?.episode_number ?? 1,
    title,
    description: (e.short_description || e.description || '').trim(),
    durationSeconds,
    watchedSeconds: Math.min(durationSeconds, Math.max(0, localWatchedSeconds)),
    releaseDate: parseReleaseDate(
      e.metadata?.release_dates?.[0]?.date ?? e.created_at
    ),
    thumbnailUrl,
    dropoutUrl,
    isNew: isRecentRelease(e.created_at),
  };
}

function isInProgress(ep: Episode): boolean {
  if (ep.durationSeconds <= 0) return false;
  const ratio = ep.watchedSeconds / ep.durationSeconds;
  return ep.watchedSeconds >= 15 && ratio < 0.92;
}

function buildEpisodeShelfItem(ep: Episode, showProgress: boolean): ShelfItem {
  const progressPercent =
    showProgress && ep.durationSeconds > 0
      ? Math.min(99, Math.max(1, Math.round((ep.watchedSeconds / ep.durationSeconds) * 100)))
      : undefined;

  return {
    id: `ep-${ep.id}`,
    type: 'episode',
    seriesSlug: ep.seriesSlug,
    title: ep.title,
    subtitle: `${ep.seriesTitle} · S${ep.seasonNumber}E${ep.episodeNumber}`,
    meta: formatDurationShort(ep.durationSeconds),
    imageUrl: ep.thumbnailUrl,
    backdropUrl: ep.thumbnailUrl,
    accentColor: '#FEEA3B',
    badge: ep.isNew ? 'NEW' : undefined,
    progressPercent,
    remainingLabel: showProgress
      ? formatRemainingShort(ep.durationSeconds, ep.watchedSeconds)
      : undefined,
    episode: ep,
  };
}

function buildSeriesShelfItem(series: Series, aspect: 'landscape' | 'poster'): ShelfItem {
  const seasonLabel =
    series.seasonCount === 1 ? '1 Season' : `${series.seasonCount} Seasons`;
  return {
    id: `series-${series.slug}`,
    type: 'series',
    seriesSlug: series.slug,
    title: series.title,
    subtitle: '',
    meta: `${seasonLabel} · ${series.yearRange}`,
    imageUrl: aspect === 'poster' ? series.posterUrl : series.backdropUrl || series.posterUrl,
    backdropUrl: series.backdropUrl || series.posterUrl,
    accentColor: series.accentColor,
    badge: series.badge,
    series,
  };
}

export class DropoutCatalogService {
  private readonly sessionManager: DropoutSessionManager;
  private readonly progressStore: ProgressStore;

  private allSeriesCache: { fetchedAt: number; items: Series[] } | null = null;
  private shelvesCache: { fetchedAt: number; items: Shelf[] } | null = null;
  private readonly seriesIdBySlug = new Map<string, number>();
  private readonly seriesSlugById = new Map<number, string>();
  private readonly seriesDetailCache = new Map<
    string,
    { fetchedAt: number; series: Series }
  >();
  private readonly episodeCache = new Map<string, Episode>();
  private readonly videoSubtitlesCache = new Map<string, string[]>();
  private myListSlugsCache: string[] | null = null;

  constructor(
    sessionManager: DropoutSessionManager,
    progressStore: ProgressStore
  ) {
    this.sessionManager = sessionManager;
    this.progressStore = progressStore;
  }

  clearCaches(): void {
    this.allSeriesCache = null;
    this.shelvesCache = null;
    this.seriesDetailCache.clear();
    this.myListSlugsCache = null;
  }

  private rememberCollection(raw: VhxCollectionItem, series: Series): void {
    if (raw.id) {
      this.seriesIdBySlug.set(series.slug, raw.id);
      this.seriesSlugById.set(raw.id, series.slug);
    }
  }

  private rememberEpisode(ep: Episode, subtitles?: string[]): void {
    const localWatched = this.progressStore.get(ep.id);
    const merged: Episode = {
      ...ep,
      watchedSeconds: Math.min(
        ep.durationSeconds,
        Math.max(ep.watchedSeconds, localWatched)
      ),
    };
    this.episodeCache.set(merged.id, merged);
    if (subtitles && subtitles.length > 0) {
      this.videoSubtitlesCache.set(merged.id, subtitles);
    }
  }

  private extractSubtitles(video: VhxVideoItem): string[] {
    const list =
      video.tracks?.subtitles ?? video._embedded?.subtitles ?? [];
    const labels = list
      .map((t) => (t.label || t.language || '').trim())
      .filter(Boolean);
    return Array.from(new Set(labels));
  }

  private async fetchCollectionItems<T>(
    url: string,
    maxPages = 2
  ): Promise<T[]> {
    const items: T[] = [];
    let nextUrl: string | null = url;
    let pages = 0;

    while (nextUrl && pages < maxPages) {
      const page: VhxPagedResponse<T> =
        await this.sessionManager.fetchJson<VhxPagedResponse<T>>(nextUrl);
      const batch = page._embedded?.items ?? [];
      items.push(...batch);
      nextUrl = page._links?.next?.href ?? null;
      pages += 1;
    }

    return items;
  }

  async getAllSeries(): Promise<Series[]> {
    const now = Date.now();
    if (this.allSeriesCache && now - this.allSeriesCache.fetchedAt < 10 * 60_000) {
      return this.allSeriesCache.items;
    }

    const bootstrap = await this.sessionManager.getBootstrap();

    // Find "All Series" row from hub if present, else use Dropout's official All Series collection ID
    const allSeriesRow = bootstrap.hubRows.find(
      (r) => r.slug === 'all-series' || r.name.toLowerCase() === 'all series'
    );
    const baseUrl =
      allSeriesRow?.itemsHref ??
      `${bootstrap.apiV1Url}/collections/${DEFAULT_ALL_SERIES_COLLECTION_ID}/items?include_embedded=true&product=${encodeURIComponent(
        `${bootstrap.apiV1Url}/products/${bootstrap.productId}`
      )}`;

    const sep = baseUrl.includes('?') ? '&' : '?';
    const rawItems = await this.fetchCollectionItems<VhxCollectionItem>(
      `${baseUrl}${sep}per_page=100`,
      3
    );

    const seen = new Set<string>();
    const seriesList: Series[] = [];

    for (const raw of rawItems) {
      if (!raw || (raw.type && raw.type !== 'series' && raw.type !== 'collection')) {
        continue;
      }
      const mapped = mapVhxCollectionToSeries(raw);
      if (seen.has(mapped.slug)) continue;
      seen.add(mapped.slug);
      this.rememberCollection(raw, mapped);
      seriesList.push(mapped);
    }

    this.allSeriesCache = { fetchedAt: now, items: seriesList };
    return seriesList;
  }

  async getFeaturedSeries(): Promise<Series> {
    const bootstrap = await this.sessionManager.getBootstrap();
    const featuredRow =
      bootstrap.hubRows.find((r) => r.isFeatured || r.slug === 'featured') ??
      bootstrap.hubRows[0];

    if (featuredRow?.itemsHref) {
      try {
        const items = await this.fetchCollectionItems<
          VhxCollectionItem | VhxVideoItem
        >(featuredRow.itemsHref, 1);
        const firstSeries = items.find(
          (item): item is VhxCollectionItem =>
            item.type === 'series' || item.type === 'collection'
        );
        if (firstSeries) {
          const summary = mapVhxCollectionToSeries(firstSeries);
          this.rememberCollection(firstSeries, summary);
          const detailed = await this.getSeriesBySlug(summary.slug);
          if (detailed) return detailed;
          return summary;
        }
      } catch {
        // Fall through to first show from All Series
      }
    }

    const all = await this.getAllSeries();
    const fallback = all[0];
    if (fallback) {
      return (await this.getSeriesBySlug(fallback.slug)) ?? fallback;
    }

    return {
      slug: 'game-changer',
      title: 'Game Changer',
      tagline: 'The only game show where the game changes every show.',
      description: 'The only game show where the game changes every show.',
      category: 'game-show',
      categoryLabel: 'Game Show',
      accentColor: '#FEEA3B',
      secondaryColor: '#FF6B1A',
      yearRange: 'Dropout',
      seasonCount: 1,
      episodeCount: 0,
      posterUrl: '',
      backdropUrl: '',
      seasons: [],
    };
  }

  async getHomeShelves(): Promise<Shelf[]> {
    const now = Date.now();
    const continueEpisodes = await this.getContinueWatching().catch(() => []);

    if (this.shelvesCache && now - this.shelvesCache.fetchedAt < 5 * 60_000) {
      return this.mergeContinueShelf(continueEpisodes, this.shelvesCache.items);
    }

    const bootstrap = await this.sessionManager.getBootstrap();
    const allRows: VhxHubRowLink[] = [...bootstrap.hubRows];

    // Load page 2 of official Dropout Browse Hub for additional curated shelves
    if (bootstrap.hubNextHref) {
      try {
        const nextUrl = bootstrap.hubNextHref.replace(/per_page=\d+/, 'per_page=8');
        const page2 = await this.sessionManager.fetchJson<
          VhxPagedResponse<{
            name?: string;
            slug?: string;
            items_count?: number;
            is_featured?: boolean;
            is_automatic?: boolean;
            thumbnail_type?: string | null;
            _links?: {
              items?: { href?: string | null };
              collection_page?: { href?: string | null };
            };
          }>
        >(nextUrl);

        for (const row of page2._embedded?.items ?? []) {
          if (!row?.name || allRows.some((r) => r.slug === row.slug)) continue;
          allRows.push({
            name: row.name,
            slug: row.slug ?? slugify(row.name),
            itemsCount: Number(row.items_count ?? 0),
            isFeatured: Boolean(row.is_featured),
            isAutomatic: Boolean(row.is_automatic),
            thumbnailType: row.thumbnail_type ?? null,
            itemsHref: row._links?.items?.href ?? null,
            collectionPageHref: row._links?.collection_page?.href ?? null,
          });
        }
      } catch {
        // Page 1 rows are sufficient if page 2 fails
      }
    }

    // Select curated home shelves (exclude huge "All Series" dump since it has its own tab)
    const selectedRows = allRows
      .filter((row) => row.itemsHref && row.slug !== 'all-series')
      .slice(0, 8);

    const resolved = await Promise.allSettled(
      selectedRows.map(async (row): Promise<Shelf | null> => {
        if (!row.itemsHref) return null;
        const sep = row.itemsHref.includes('?') ? '&' : '?';
        const rawItems = await this.fetchCollectionItems<
          VhxCollectionItem | VhxVideoItem
        >(`${row.itemsHref}${sep}per_page=20`, 1);

        if (rawItems.length === 0) return null;

        const videoCount = rawItems.filter((item) => item.type === 'video').length;
        const seriesCount = rawItems.length - videoCount;
        const preferPoster =
          seriesCount >= videoCount &&
          (row.thumbnailType === 'aspect_ratio_2_3' ||
            row.slug === 'featured' ||
            row.slug === 'trending' ||
            row.slug === 'dropout-originals');
        const cardAspect: 'landscape' | 'poster' = preferPoster
          ? 'poster'
          : 'landscape';

        const shelfItems: ShelfItem[] = [];

        for (const raw of rawItems) {
          if (raw.type === 'video') {
            const ep = mapVhxVideoToEpisode(raw as VhxVideoItem, {
              localWatchedSeconds: this.progressStore.get(String(raw.id)),
            });
            this.rememberEpisode(ep, this.extractSubtitles(raw as VhxVideoItem));
            shelfItems.push(buildEpisodeShelfItem(ep, isInProgress(ep)));
          } else {
            const col = raw as VhxCollectionItem;
            const series = mapVhxCollectionToSeries(col);
            this.rememberCollection(col, series);
            shelfItems.push(buildSeriesShelfItem(series, cardAspect));
          }
        }

        if (shelfItems.length === 0) return null;

        return {
          id: row.slug || slugify(row.name),
          title: row.name,
          cardAspect,
          items: shelfItems,
        };
      })
    );

    const baseShelves: Shelf[] = [];
    for (const res of resolved) {
      if (res.status === 'fulfilled' && res.value) {
        baseShelves.push(res.value);
      }
    }

    this.shelvesCache = { fetchedAt: now, items: baseShelves };
    return this.mergeContinueShelf(continueEpisodes, baseShelves);
  }

  private mergeContinueShelf(
    continueEpisodes: Episode[],
    baseShelves: Shelf[]
  ): Shelf[] {
    if (continueEpisodes.length === 0) {
      return baseShelves;
    }
    const continueShelf: Shelf = {
      id: 'continue-watching',
      title: 'Continue Watching',
      cardAspect: 'landscape',
      items: continueEpisodes.map((ep) => buildEpisodeShelfItem(ep, true)),
    };
    return [continueShelf, ...baseShelves];
  }

  async getSeriesBySlug(slug: string): Promise<Series | null> {
    const cleanSlug = slug.trim();
    if (!cleanSlug) return null;

    const cached = this.seriesDetailCache.get(cleanSlug);
    if (cached && Date.now() - cached.fetchedAt < 10 * 60_000) {
      return this.applyLocalProgressToSeries(cached.series);
    }

    const bootstrap = await this.sessionManager.getBootstrap();

    // Ensure collection ID is known
    let collectionId = this.seriesIdBySlug.get(cleanSlug);
    if (!collectionId) {
      await this.getAllSeries().catch(() => []);
      collectionId = this.seriesIdBySlug.get(cleanSlug);
    }
    if (!collectionId) {
      try {
        const html = await this.sessionManager.fetchHtml(
          `${DROPOUT_ORIGIN}/${encodeURIComponent(cleanSlug)}`
        );
        const parsedId = parseCollectionIdFromHtml(html);
        if (parsedId) {
          collectionId = parsedId;
          this.seriesIdBySlug.set(cleanSlug, parsedId);
          this.seriesSlugById.set(parsedId, cleanSlug);
        }
      } catch {
        return null;
      }
    }

    if (!collectionId) return null;

    const productQuery = `product=${encodeURIComponent(
      `${bootstrap.apiV1Url}/products/${bootstrap.productId}`
    )}`;

    const rawCollection =
      await this.sessionManager.fetchJson<VhxCollectionItem>(
        `${bootstrap.apiV1Url}/collections/${collectionId}?${productQuery}`
      );

    const children = await this.fetchCollectionItems<
      VhxCollectionItem | VhxVideoItem
    >(
      `${bootstrap.apiV1Url}/collections/${collectionId}/items?${productQuery}&per_page=50`,
      2
    );

    const seriesTitle = (rawCollection.title || rawCollection.name || cleanSlug).trim();
    const seasons: Season[] = [];

    const seasonCollections = children.filter(
      (child): child is VhxCollectionItem =>
        child.type === 'season' || child.type === 'collection'
    );
    const directVideos = children.filter(
      (child): child is VhxVideoItem => child.type === 'video'
    );

    if (seasonCollections.length > 0) {
      // Load episodes for each season in parallel (cap concurrency politely by batching)
      const seasonResults = await Promise.allSettled(
        seasonCollections.map(async (seasonRaw, idx): Promise<Season> => {
          const seasonNum =
            seasonRaw.season_number ?? Math.max(1, seasonCollections.length - idx);
          const seasonTitle = (seasonRaw.name || `Season ${seasonNum}`).trim();
          const itemsHref =
            seasonRaw._links?.items?.href ??
            `${bootstrap.apiV1Url}/collections/${seasonRaw.id}/items?${productQuery}`;
          const sep = itemsHref.includes('?') ? '&' : '?';

          const rawVideos = await this.fetchCollectionItems<VhxVideoItem>(
            `${itemsHref}${sep}per_page=60`,
            2
          );

          const episodes: Episode[] = rawVideos
            .filter((v) => v && (v.type === 'video' || !v.type))
            .map((video, epIdx) => {
              const ep = mapVhxVideoToEpisode(video, {
                seriesSlug: cleanSlug,
                seriesTitle,
                seasonNumber: seasonNum,
                episodeNumber: video.episode_number ?? epIdx + 1,
                localWatchedSeconds: this.progressStore.get(String(video.id)),
              });
              this.rememberEpisode(ep, this.extractSubtitles(video));
              return ep;
            });

          const year = Number(
            (seasonRaw.created_at || rawCollection.created_at || '2025').slice(0, 4)
          );

          return {
            number: seasonNum,
            title: seasonTitle,
            year: Number.isFinite(year) ? year : 2025,
            episodes,
          };
        })
      );

      for (const res of seasonResults) {
        if (res.status === 'fulfilled' && res.value.episodes.length > 0) {
          seasons.push(res.value);
        }
      }
    } else if (directVideos.length > 0) {
      const episodes = directVideos.map((video, idx) => {
        const ep = mapVhxVideoToEpisode(video, {
          seriesSlug: cleanSlug,
          seriesTitle,
          seasonNumber: 1,
          episodeNumber: video.episode_number ?? idx + 1,
          localWatchedSeconds: this.progressStore.get(String(video.id)),
        });
        this.rememberEpisode(ep, this.extractSubtitles(video));
        return ep;
      });
      const year = Number((rawCollection.created_at || '2025').slice(0, 4));
      seasons.push({
        number: 1,
        title: 'Episodes',
        year: Number.isFinite(year) ? year : 2025,
        episodes,
      });
    }

    const detailedSeries = mapVhxCollectionToSeries(rawCollection, seasons);
    this.rememberCollection(rawCollection, detailedSeries);
    this.seriesDetailCache.set(detailedSeries.slug, {
      fetchedAt: Date.now(),
      series: detailedSeries,
    });
    if (detailedSeries.slug !== cleanSlug) {
      this.seriesDetailCache.set(cleanSlug, {
        fetchedAt: Date.now(),
        series: detailedSeries,
      });
    }

    return detailedSeries;
  }

  private applyLocalProgressToSeries(series: Series): Series {
    return {
      ...series,
      seasons: series.seasons.map((season) => ({
        ...season,
        episodes: season.episodes.map((ep) => {
          const local = this.progressStore.get(ep.id);
          return local > 0
            ? { ...ep, watchedSeconds: Math.min(ep.durationSeconds, local) }
            : ep;
        }),
      })),
    };
  }

  async getContinueWatching(): Promise<Episode[]> {
    const bootstrap = await this.sessionManager.getBootstrap();
    const byId = new Map<string, Episode>();

    // 1. Fetch official Vimeo OTT Continue Watching when signed in
    if (bootstrap.session.authenticated && bootstrap.userId) {
      try {
        const url = `${bootstrap.apiV2Url}/v2/sites/${bootstrap.siteId}/users/${bootstrap.userId}/watching?include_collections=1`;
        const data =
          await this.sessionManager.fetchJson<VhxWatchingV2Response>(url);

        const rawEntries: VhxWatchingEntry[] = [
          ...(data.items ?? []),
          ...((data._embedded?.items ?? []).map((v): VhxWatchingEntry => ({ video: v }))),
        ];

        for (const entry of rawEntries) {
          const video = entry.video ?? entry.entity;
          if (!video || !video.id) continue;
          const time =
            entry.time ?? entry.position ?? entry.seconds ?? entry.progress ?? video.time ?? 0;
          const col = entry.series ?? entry.collection;
          const ep = mapVhxVideoToEpisode(
            { ...video, time },
            {
              seriesSlug: col?.slug,
              seriesTitle: col?.name || col?.title,
              localWatchedSeconds: this.progressStore.get(String(video.id)),
            }
          );
          this.rememberEpisode(ep, this.extractSubtitles(video));
          if (isInProgress(ep)) {
            byId.set(ep.id, ep);
          }
        }
      } catch {
        // Fall back to local watch progress cache if watching endpoint unavailable
      }
    }

    // 2. Merge locally tracked watch progress from active sessions
    for (const [epId, seconds] of Object.entries(this.progressStore.getAll())) {
      const cached = this.episodeCache.get(epId);
      if (!cached) continue;
      const merged: Episode = {
        ...cached,
        watchedSeconds: Math.min(cached.durationSeconds, seconds),
      };
      if (isInProgress(merged)) {
        byId.set(merged.id, merged);
      } else {
        byId.delete(merged.id);
      }
    }

    return Array.from(byId.values());
  }

  async getMyListSlugs(): Promise<string[]> {
    const bootstrap = await this.sessionManager.getBootstrap();
    if (!bootstrap.session.authenticated) {
      return [];
    }

    if (this.myListSlugsCache) {
      return [...this.myListSlugsCache];
    }

    try {
      await this.getAllSeries().catch(() => []);
      const url = `${bootstrap.apiV1Url}/me/watchlist?site=${bootstrap.siteId}&per_page=100`;
      const rawItems = await this.fetchCollectionItems<
        VhxCollectionItem & { collection?: VhxCollectionItem }
      >(url, 3);

      const slugs: string[] = [];
      for (const item of rawItems) {
        const col = item.collection ?? item;
        if (!col) continue;
        const slug =
          col.slug ||
          this.seriesSlugById.get(col.id) ||
          extractSlugFromUrl(col._links?.collection_page?.href);
        if (slug && !slugs.includes(slug)) {
          if (col.id) {
            this.seriesIdBySlug.set(slug, col.id);
            this.seriesSlugById.set(col.id, slug);
          }
          slugs.push(slug);
        }
      }
      this.myListSlugsCache = slugs;
      return [...slugs];
    } catch {
      return [];
    }
  }

  async toggleMyList(seriesSlug: string): Promise<string[]> {
    const bootstrap = await this.sessionManager.getBootstrap();
    if (!bootstrap.session.authenticated) {
      return [];
    }

    const current = await this.getMyListSlugs();
    let collectionId = this.seriesIdBySlug.get(seriesSlug);
    if (!collectionId) {
      await this.getSeriesBySlug(seriesSlug);
      collectionId = this.seriesIdBySlug.get(seriesSlug);
    }
    if (!collectionId) {
      return current;
    }

    const isCurrentlyInList = current.includes(seriesSlug);
    const collectionHref = `${bootstrap.apiV1Url}/collections/${collectionId}`;
    const endpoint = `${bootstrap.apiV1Url}/me/watchlist?collection=${encodeURIComponent(
      collectionHref
    )}`;

    await this.sessionManager.fetchJson<void>(endpoint, {
      method: isCurrentlyInList ? 'DELETE' : 'PUT',
    });

    const next = isCurrentlyInList
      ? current.filter((s) => s !== seriesSlug)
      : [seriesSlug, ...current];
    this.myListSlugsCache = next;
    return [...next];
  }

  async search(query: string): Promise<SearchResults> {
    const trimmed = query.trim();
    if (!trimmed) {
      const all = await this.getAllSeries();
      return {
        query: '',
        series: all.slice(0, 8),
        episodes: [],
      };
    }

    const bootstrap = await this.sessionManager.getBootstrap();
    const baseUrl = `${bootstrap.apiV2Url}/v2/sites/${bootstrap.siteId}/search`;

    const buildSearchUrl = (type: string) => {
      const params = new URLSearchParams({
        q: trimmed,
        type,
        page: '1',
        include_coming_soon: '1',
      });
      return `${baseUrl}?${params.toString()}`;
    };

    const [colRes, vidRes] = await Promise.allSettled([
      this.sessionManager.fetchJson<VhxSearchResponse>(buildSearchUrl('collection')),
      this.sessionManager.fetchJson<VhxSearchResponse>(buildSearchUrl('video')),
    ]);

    const combinedResults: VhxSearchResultEntry[] = [
      ...(colRes.status === 'fulfilled' ? colRes.value.results ?? [] : []),
      ...(vidRes.status === 'fulfilled' ? vidRes.value.results ?? [] : []),
    ];

    const series: Series[] = [];
    const episodes: Episode[] = [];
    const seenSlugs = new Set<string>();
    const seenEpIds = new Set<string>();

    for (const entry of combinedResults) {
      if (entry.entity_type === 'collection' || entry.entity_type === 'series') {
        const s = mapSearchEntityToSeries(entry);
        if (s && !seenSlugs.has(s.slug)) {
          seenSlugs.add(s.slug);
          if (entry.entity?.id) {
            this.seriesIdBySlug.set(s.slug, entry.entity.id);
            this.seriesSlugById.set(entry.entity.id, s.slug);
          }
          series.push(s);
        }
      } else if (entry.entity_type === 'video') {
        const ep = mapSearchEntityToEpisode(
          entry,
          this.progressStore.get(String(entry.entity?.id ?? ''))
        );
        if (ep && !seenEpIds.has(ep.id)) {
          seenEpIds.add(ep.id);
          this.rememberEpisode(ep);
          episodes.push(ep);
        }
      }
    }

    return { query: trimmed, series, episodes };
  }

  async getPlaybackSource(episodeId: string): Promise<PlaybackSource | null> {
    const bootstrap = await this.sessionManager.getBootstrap();
    let episode = this.episodeCache.get(episodeId) ?? null;
    let subtitles = this.videoSubtitlesCache.get(episodeId) ?? [];

    // Fetch full video details from official VHX API if needed
    if (/^\d+$/.test(episodeId)) {
      try {
        const video = await this.sessionManager.fetchJson<VhxVideoItem>(
          `${bootstrap.apiV1Url}/videos/${episodeId}`
        );
        const mapped = mapVhxVideoToEpisode(video, {
          seriesSlug: episode?.seriesSlug,
          seriesTitle: episode?.seriesTitle,
          seasonNumber: episode?.seasonNumber,
          episodeNumber: episode?.episodeNumber,
          localWatchedSeconds: this.progressStore.get(episodeId),
        });
        subtitles = this.extractSubtitles(video);
        this.rememberEpisode(mapped, subtitles);
        episode = this.episodeCache.get(mapped.id) ?? mapped;
      } catch {
        // Keep cached episode if direct video lookup fails
      }
    }

    if (!episode) {
      return null;
    }

    // Resolve official embed URL from the episode's watch.dropout.tv page (uses live session cookies)
    let embedUrl: string | null = null;
    try {
      const watchHtml = await this.sessionManager.fetchHtml(episode.dropoutUrl);
      const embedInfo = parseEpisodeEmbedConfig(watchHtml);
      embedUrl = embedInfo.embedUrl;
    } catch {
      // Fallback to standard official Vimeo OTT embed URL below
    }

    if (!embedUrl && /^\d+$/.test(episode.id)) {
      const params = new URLSearchParams({
        api: '1',
        autoplay: '1',
        color: 'feea3b',
        is_trailer: 'false',
        live: '0',
        locale: 'en',
        playsinline: '1',
        product_id: String(bootstrap.productId),
        vimeo: '1',
      });
      embedUrl = `https://embed.vhx.tv/videos/${episode.id}?${params.toString()}`;
    }

    if (!embedUrl) {
      return null;
    }

    // Load series detail to resolve series metadata & nextEpisode
    const series =
      (episode.seriesSlug
        ? await this.getSeriesBySlug(episode.seriesSlug).catch(() => null)
        : null) ?? {
        slug: episode.seriesSlug || 'dropout',
        title: episode.seriesTitle || 'Dropout',
        tagline: '',
        description: episode.description,
        category: inferContentCategory(episode.seriesTitle, episode.seriesSlug),
        categoryLabel: 'Dropout',
        accentColor: '#FEEA3B',
        secondaryColor: '#FF6B1A',
        yearRange: 'Dropout',
        seasonCount: 1,
        episodeCount: 1,
        posterUrl: episode.thumbnailUrl,
        backdropUrl: episode.thumbnailUrl,
        seasons: [],
      };

    // Find previous & next episodes within the series
    let previousEpisode: Episode | null = null;
    let nextEpisode: Episode | null = null;
    for (const season of series.seasons) {
      const idx = season.episodes.findIndex((e) => e.id === episode.id);
      if (idx >= 0) {
        if (idx > 0) {
          previousEpisode = season.episodes[idx - 1];
        } else {
          const prevSeason = series.seasons.find(
            (s) => s.number === season.number - 1
          );
          const prevEps = prevSeason?.episodes ?? [];
          previousEpisode = prevEps.length > 0 ? prevEps[prevEps.length - 1] : null;
        }

        if (idx + 1 < season.episodes.length) {
          nextEpisode = season.episodes[idx + 1];
        } else {
          // Check next higher season number
          const nextSeason = series.seasons.find(
            (s) => s.number === season.number + 1
          );
          nextEpisode = nextSeason?.episodes[0] ?? null;
        }
        break;
      }
    }

    const resumeSeconds = isInProgress(episode) ? episode.watchedSeconds : 0;

    return {
      episode,
      series,
      embedUrl,
      captionsAvailable:
        subtitles.length > 0 ? subtitles : ['English'],
      qualities: ['Auto', '1080p', '720p', '540p', '360p'],
      resumeSeconds,
      previousEpisode,
      nextEpisode,
    };
  }

  async saveWatchProgress(
    episodeId: string,
    watchedSeconds: number
  ): Promise<void> {
    const safeSeconds = Math.max(0, Math.floor(watchedSeconds));
    this.progressStore.set(episodeId, safeSeconds);

    const cached = this.episodeCache.get(episodeId);
    if (cached) {
      const clamped = Math.min(cached.durationSeconds, safeSeconds);
      this.episodeCache.set(episodeId, {
        ...cached,
        watchedSeconds: clamped,
      });
    }
  }
}
