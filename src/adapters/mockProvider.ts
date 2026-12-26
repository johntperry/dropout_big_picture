import type {
  AuthSession,
  Episode,
  PlaybackSource,
  SearchResults,
  Series,
  Shelf,
  ShelfItem,
} from '@/types/catalog';
import type { DropoutProvider } from './types';
import { DEFAULT_MY_LIST_SLUGS, MOCK_CATALOG } from '@/data/mockCatalog';

export const PROGRESS_STORAGE_KEY = 'dbp_progress_v1';
export const MY_LIST_STORAGE_KEY = 'dbp_mylist_v1';
export const AUTH_STORAGE_KEY = 'dbp_auth_v1';

const COMPLETION_THRESHOLD = 0.95;
const CAPTIONS_AVAILABLE = ['English (CC)', 'English (SDH)'];
const STREAM_QUALITIES = ['Auto (1080p)', '1080p', '720p', '480p'];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface MockProviderOptions {
  /** Override storage backend (defaults to safe localStorage with in-memory fallback) */
  storage?: StorageLike | null;
}

interface StoredProgressEntry {
  watchedSeconds: number;
  updatedAt: number;
}

type StoredProgressMap = Record<string, StoredProgressEntry>;

const DEFAULT_AUTH_SESSION: AuthSession = {
  authenticated: true,
  mode: 'mock',
  email: 'demo@dropout.tv',
  displayName: 'Dropout Fan',
  subscriptionStatus: 'active',
};

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0m';
  }
  const roundedSeconds = Math.round(seconds);
  if (roundedSeconds < 60) {
    return `${roundedSeconds}s`;
  }
  const totalMinutes = Math.round(roundedSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) {
    return `${minutes}m`;
  }
  if (minutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${minutes}m`;
}

export function formatRemaining(durationSeconds: number, watchedSeconds: number): string {
  const safeDuration = Math.max(0, Number.isFinite(durationSeconds) ? durationSeconds : 0);
  const safeWatched = Math.max(0, Number.isFinite(watchedSeconds) ? watchedSeconds : 0);
  const remaining = Math.max(0, safeDuration - safeWatched);
  if (remaining <= 0) {
    return 'Watched';
  }
  if (remaining < 60) {
    return '1m left';
  }
  return `${formatDuration(remaining)} left`;
}

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

function resolveDefaultStorage(): StorageLike {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      const probeKey = '__dbp_storage_probe__';
      globalThis.localStorage.setItem(probeKey, '1');
      globalThis.localStorage.removeItem(probeKey);
      return globalThis.localStorage;
    }
  } catch {
    // Headless, restricted iframe, or sandboxed test environment: fall back cleanly.
  }
  return createMemoryStorage();
}

function deriveDisplayName(email: string): string {
  const localPart = email.split('@')[0] ?? 'Dropout Fan';
  const cleaned = localPart
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
  return cleaned || 'Dropout Fan';
}

function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function isInProgress(watchedSeconds: number, durationSeconds: number): boolean {
  if (durationSeconds <= 0) return false;
  return watchedSeconds > 0 && watchedSeconds < durationSeconds * COMPLETION_THRESHOLD;
}

function computeProgressPercent(watchedSeconds: number, durationSeconds: number): number {
  if (durationSeconds <= 0 || watchedSeconds <= 0) return 0;
  return Math.min(100, Math.max(1, Math.round((watchedSeconds / durationSeconds) * 100)));
}

export class MockDropoutProvider implements DropoutProvider {
  readonly id = 'mock' as const;
  readonly label = 'Dropout Demo Catalog';

  private readonly storage: StorageLike;
  private readonly fallbackMemory: StorageLike = createMemoryStorage();

  constructor(options?: MockProviderOptions) {
    if (options && 'storage' in options) {
      this.storage = options.storage ?? createMemoryStorage();
    } else {
      this.storage = resolveDefaultStorage();
    }
  }

  private readJson<T>(key: string): T | null {
    try {
      const raw = this.storage.getItem(key);
      if (raw === null) return null;
      return JSON.parse(raw) as T;
    } catch {
      try {
        const fallbackRaw = this.fallbackMemory.getItem(key);
        return fallbackRaw ? (JSON.parse(fallbackRaw) as T) : null;
      } catch {
        return null;
      }
    }
  }

  private writeJson<T>(key: string, value: T): void {
    const serialized = JSON.stringify(value);
    try {
      this.storage.setItem(key, serialized);
    } catch {
      this.fallbackMemory.setItem(key, serialized);
    }
  }

  private readProgressMap(): StoredProgressMap {
    const raw = this.readJson<Record<string, number | StoredProgressEntry>>(PROGRESS_STORAGE_KEY);
    if (!raw || typeof raw !== 'object') {
      return {};
    }
    const normalized: StoredProgressMap = {};
    for (const [episodeId, entry] of Object.entries(raw)) {
      if (typeof entry === 'number' && Number.isFinite(entry)) {
        normalized[episodeId] = { watchedSeconds: Math.max(0, entry), updatedAt: 0 };
      } else if (
        entry &&
        typeof entry === 'object' &&
        typeof entry.watchedSeconds === 'number' &&
        Number.isFinite(entry.watchedSeconds)
      ) {
        normalized[episodeId] = {
          watchedSeconds: Math.max(0, entry.watchedSeconds),
          updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : 0,
        };
      }
    }
    return normalized;
  }

  private hydrateSeries(series: Series, progressMap: StoredProgressMap): Series {
    return {
      ...series,
      cast: series.cast ? [...series.cast] : undefined,
      seasons: series.seasons.map((season) => ({
        ...season,
        episodes: season.episodes.map((ep) => {
          const override = progressMap[ep.id];
          const rawWatched = override ? override.watchedSeconds : ep.watchedSeconds;
          const watchedSeconds = Math.min(ep.durationSeconds, Math.max(0, Math.round(rawWatched)));
          return {
            ...ep,
            watchedSeconds,
          };
        }),
      })),
    };
  }

  private getHydratedCatalog(): { catalog: Series[]; progressMap: StoredProgressMap } {
    const progressMap = this.readProgressMap();
    const catalog = MOCK_CATALOG.map((series) => this.hydrateSeries(series, progressMap));
    return { catalog, progressMap };
  }

  private buildEpisodeShelfItem(
    episode: Episode,
    series: Series,
    mode: 'continue' | 'recommended' | 'recent' | 'dimension20',
    subtitleOverride?: string
  ): ShelfItem {
    const inProgress = isInProgress(episode.watchedSeconds, episode.durationSeconds);
    const remainingLabel = inProgress
      ? formatRemaining(episode.durationSeconds, episode.watchedSeconds)
      : undefined;
    const progressPercent = inProgress
      ? computeProgressPercent(episode.watchedSeconds, episode.durationSeconds)
      : undefined;

    const epCode = `S${episode.seasonNumber}E${episode.episodeNumber}`;
    const meta =
      mode === 'continue' && remainingLabel
        ? `${epCode} · ${remainingLabel}`
        : `${epCode} · ${formatDuration(episode.durationSeconds)}`;

    return {
      id: `${mode}-${episode.id}`,
      type: 'episode',
      seriesSlug: series.slug,
      title: episode.title,
      subtitle: subtitleOverride ?? series.title,
      meta,
      imageUrl: episode.thumbnailUrl,
      backdropUrl: series.backdropUrl,
      accentColor: series.accentColor,
      badge: episode.isNew ? 'NEW' : undefined,
      progressPercent,
      remainingLabel,
      episode,
      series,
    };
  }

  private buildSeriesShelfItem(series: Series, shelfPrefix: string, aspect: 'poster' | 'landscape'): ShelfItem {
    const seasonLabel = series.seasonCount === 1 ? '1 Season' : `${series.seasonCount} Seasons`;
    return {
      id: `${shelfPrefix}-${series.slug}`,
      type: 'series',
      seriesSlug: series.slug,
      title: series.title,
      subtitle: '',
      meta: `${seasonLabel} · ${series.yearRange}`,
      imageUrl: aspect === 'poster' ? series.posterUrl : series.backdropUrl,
      backdropUrl: series.backdropUrl,
      accentColor: series.accentColor,
      badge: series.badge,
      series,
    };
  }

  async getAuthSession(): Promise<AuthSession> {
    const saved = this.readJson<AuthSession>(AUTH_STORAGE_KEY);
    if (
      saved &&
      typeof saved === 'object' &&
      typeof saved.authenticated === 'boolean' &&
      (saved.mode === 'mock' || saved.mode === 'live')
    ) {
      return { ...saved };
    }
    return { ...DEFAULT_AUTH_SESSION };
  }

  async requestMagicLinkSignIn(email: string): Promise<{ ok: boolean; message: string }> {
    const normalized = email.trim().toLowerCase();
    if (!isValidEmail(normalized)) {
      return {
        ok: false,
        message: 'Please enter a valid email address to receive a sign-in link.',
      };
    }

    const session: AuthSession = {
      authenticated: true,
      mode: 'mock',
      email: normalized,
      displayName: deriveDisplayName(normalized),
      subscriptionStatus: 'active',
    };
    this.writeJson(AUTH_STORAGE_KEY, session);

    return {
      ok: true,
      message: `Magic sign-in link confirmed for ${normalized}. You are now signed in (Demo Mode).`,
    };
  }

  async signOut(): Promise<AuthSession> {
    const signedOut: AuthSession = {
      authenticated: false,
      mode: 'mock',
      email: null,
      displayName: null,
      subscriptionStatus: 'signed-out',
    };
    this.writeJson(AUTH_STORAGE_KEY, signedOut);
    return { ...signedOut };
  }

  async getFeaturedSeries(): Promise<Series> {
    const { catalog } = this.getHydratedCatalog();
    return catalog.find((series) => series.slug === 'game-changer') ?? catalog[0];
  }

  async getAllSeries(): Promise<Series[]> {
    const { catalog } = this.getHydratedCatalog();
    return catalog;
  }

  async getSeriesBySlug(slug: string): Promise<Series | null> {
    const { catalog } = this.getHydratedCatalog();
    return catalog.find((series) => series.slug === slug) ?? null;
  }

  async getContinueWatching(): Promise<Episode[]> {
    const { catalog, progressMap } = this.getHydratedCatalog();
    const candidates: Array<{ episode: Episode; updatedAt: number; order: number }> = [];
    let order = 0;

    for (const series of catalog) {
      for (const season of series.seasons) {
        for (const episode of season.episodes) {
          if (isInProgress(episode.watchedSeconds, episode.durationSeconds)) {
            candidates.push({
              episode,
              updatedAt: progressMap[episode.id]?.updatedAt ?? 0,
              order,
            });
          }
          order += 1;
        }
      }
    }

    candidates.sort((a, b) => {
      if (b.updatedAt !== a.updatedAt) {
        return b.updatedAt - a.updatedAt;
      }
      return a.order - b.order;
    });

    return candidates.map((item) => item.episode);
  }

  async getHomeShelves(): Promise<Shelf[]> {
    const { catalog } = this.getHydratedCatalog();
    const seriesBySlug = new Map<string, Series>(catalog.map((s) => [s.slug, s]));
    const allEpisodeEntries: Array<{ episode: Episode; series: Series; seasonTitle: string }> = [];
    const episodeEntryById = new Map<
      string,
      { episode: Episode; series: Series; seasonTitle: string }
    >();

    for (const series of catalog) {
      for (const season of series.seasons) {
        for (const episode of season.episodes) {
          const entry = { episode, series, seasonTitle: season.title };
          allEpisodeEntries.push(entry);
          episodeEntryById.set(episode.id, entry);
        }
      }
    }

    const shelves: Shelf[] = [];

    // 1. Continue Watching (only shown when in-progress episodes exist)
    const continueEpisodes = await this.getContinueWatching();
    if (continueEpisodes.length > 0) {
      shelves.push({
        id: 'continue-watching',
        title: 'Continue Watching',
        cardAspect: 'landscape',
        items: continueEpisodes
          .map((ep) => {
            const parent = seriesBySlug.get(ep.seriesSlug);
            return parent ? this.buildEpisodeShelfItem(ep, parent, 'continue') : null;
          })
          .filter((item): item is ShelfItem => item !== null),
      });
    }

    // 2. Recommended Episodes (curated standout episodes across Dropout shows)
    const recommendedIds = [
      'escape-the-greenroom',
      '100000-batmans',
      'tommy-shriggly',
      'video-store-showdown',
      'new-host-fresh-pedantry',
      'the-cookout-and-wrestling',
      'the-heaviest-piece-of-butter',
      'true-facts-about-grant',
      'whimsy-on-wheels',
    ];
    const recommendedItems = recommendedIds
      .map((id) => episodeEntryById.get(id))
      .filter(
        (entry): entry is { episode: Episode; series: Series; seasonTitle: string } =>
          Boolean(entry)
      )
      .map(({ episode, series }) =>
        this.buildEpisodeShelfItem(episode, series, 'recommended')
      );

    shelves.push({
      id: 'recommended-episodes',
      title: 'Recommended Episodes',
      cardAspect: 'landscape',
      items: recommendedItems,
    });

    // 3. Recent Uploads (top 10 episodes sorted newest releaseDate first)
    const recentEntries = [...allEpisodeEntries]
      .sort((a, b) => b.episode.releaseDate.localeCompare(a.episode.releaseDate))
      .slice(0, 10);

    shelves.push({
      id: 'recent-uploads',
      title: 'Recent Uploads',
      cardAspect: 'landscape',
      items: recentEntries.map(({ episode, series }) =>
        this.buildEpisodeShelfItem(episode, series, 'recent')
      ),
    });

    // 4. Dimension 20 (dedicated scrolling episode shelf across campaigns)
    const d20Series = seriesBySlug.get('dimension-20');
    if (d20Series) {
      const d20Items: ShelfItem[] = [];
      for (const season of d20Series.seasons) {
        for (const episode of season.episodes) {
          d20Items.push(
            this.buildEpisodeShelfItem(episode, d20Series, 'dimension20', season.title)
          );
        }
      }
      shelves.push({
        id: 'dimension-20',
        title: 'Dimension 20',
        cardAspect: 'landscape',
        items: d20Items,
      });
    }

    // 5. Popular Series (poster 2:3 series cards)
    shelves.push({
      id: 'popular-series',
      title: 'Popular Series',
      cardAspect: 'poster',
      items: catalog.map((series) => this.buildSeriesShelfItem(series, 'popular', 'poster')),
    });

    // 6. Game Shows & Improv (landscape 16:9 series cards)
    const gameAndImprov = catalog.filter(
      (series) =>
        series.category === 'game-show' ||
        series.category === 'improv' ||
        series.category === 'comedy'
    );
    shelves.push({
      id: 'game-shows-improv',
      title: 'Game Shows & Improv',
      cardAspect: 'landscape',
      items: gameAndImprov.map((series) =>
        this.buildSeriesShelfItem(series, 'game-improv', 'landscape')
      ),
    });

    return shelves;
  }

  async getMyListSlugs(): Promise<string[]> {
    const saved = this.readJson<unknown>(MY_LIST_STORAGE_KEY);
    if (Array.isArray(saved)) {
      const validSlugs = new Set(MOCK_CATALOG.map((s) => s.slug));
      return saved.filter(
        (item): item is string => typeof item === 'string' && validSlugs.has(item)
      );
    }
    return [...DEFAULT_MY_LIST_SLUGS];
  }

  async toggleMyList(seriesSlug: string): Promise<string[]> {
    const current = await this.getMyListSlugs();
    const exists = current.includes(seriesSlug);
    const validSeries = MOCK_CATALOG.some((s) => s.slug === seriesSlug);

    let next: string[];
    if (exists) {
      next = current.filter((slug) => slug !== seriesSlug);
    } else if (validSeries) {
      next = [seriesSlug, ...current];
    } else {
      next = current;
    }

    this.writeJson(MY_LIST_STORAGE_KEY, next);
    return [...next];
  }

  async search(query: string): Promise<SearchResults> {
    const trimmed = query.trim();
    const { catalog } = this.getHydratedCatalog();
    if (!trimmed) {
      return {
        query: '',
        series: catalog.slice(0, 6),
        episodes: [],
      };
    }

    const q = trimmed.toLowerCase();

    const matchedSeries = catalog
      .filter((series) => {
        const haystacks = [
          series.title,
          series.slug,
          series.tagline,
          series.description,
          series.categoryLabel,
          series.category,
          ...(series.cast ?? []),
        ];
        return haystacks.some((field) => field.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        const aTitle = a.title.toLowerCase();
        const bTitle = b.title.toLowerCase();
        const aStarts = aTitle.startsWith(q) ? 0 : aTitle.includes(q) ? 1 : 2;
        const bStarts = bTitle.startsWith(q) ? 0 : bTitle.includes(q) ? 1 : 2;
        return aStarts - bStarts;
      });

    const matchedEpisodes: Episode[] = [];
    for (const series of catalog) {
      for (const season of series.seasons) {
        for (const episode of season.episodes) {
          const epCode = `s${episode.seasonNumber}e${episode.episodeNumber}`;
          const haystacks = [
            episode.title,
            episode.description,
            episode.seriesTitle,
            season.title,
            epCode,
          ];
          if (haystacks.some((field) => field.toLowerCase().includes(q))) {
            matchedEpisodes.push(episode);
          }
        }
      }
    }

    return {
      query: trimmed,
      series: matchedSeries,
      episodes: matchedEpisodes,
    };
  }

  async getPlaybackSource(episodeId: string): Promise<PlaybackSource | null> {
    const { catalog } = this.getHydratedCatalog();

    for (const series of catalog) {
      for (let seasonIdx = 0; seasonIdx < series.seasons.length; seasonIdx += 1) {
        const season = series.seasons[seasonIdx];
        for (let epIdx = 0; epIdx < season.episodes.length; epIdx += 1) {
          const episode = season.episodes[epIdx];
          if (episode.id !== episodeId) continue;

          const prevInSeason = season.episodes[epIdx - 1] ?? null;
          const prevSeasonEps = series.seasons[seasonIdx - 1]?.episodes;
          const prevSeasonLast =
            prevSeasonEps && prevSeasonEps.length > 0
              ? prevSeasonEps[prevSeasonEps.length - 1]
              : null;
          const previousEpisode = prevInSeason ?? prevSeasonLast;

          const nextInSeason = season.episodes[epIdx + 1] ?? null;
          const nextSeasonFirst = series.seasons[seasonIdx + 1]?.episodes[0] ?? null;
          const nextEpisode = nextInSeason ?? nextSeasonFirst;

          const resumeSeconds = isInProgress(episode.watchedSeconds, episode.durationSeconds)
            ? episode.watchedSeconds
            : 0;

          return {
            episode,
            series,
            embedUrl: episode.dropoutUrl,
            captionsAvailable: [...CAPTIONS_AVAILABLE],
            qualities: [...STREAM_QUALITIES],
            resumeSeconds,
            previousEpisode,
            nextEpisode,
          };
        }
      }
    }

    return null;
  }

  async saveWatchProgress(episodeId: string, watchedSeconds: number): Promise<void> {
    let duration = Infinity;
    let found = false;

    for (const series of MOCK_CATALOG) {
      for (const season of series.seasons) {
        const ep = season.episodes.find((item) => item.id === episodeId);
        if (ep) {
          duration = ep.durationSeconds;
          found = true;
          break;
        }
      }
      if (found) break;
    }

    if (!found) {
      return;
    }

    const clamped = Math.min(
      duration,
      Math.max(0, Math.round(Number.isFinite(watchedSeconds) ? watchedSeconds : 0))
    );

    const progressMap = this.readProgressMap();
    progressMap[episodeId] = {
      watchedSeconds: clamped,
      updatedAt: Date.now(),
    };
    this.writeJson(PROGRESS_STORAGE_KEY, progressMap);
  }
}
