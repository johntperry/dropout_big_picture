// @ts-ignore — bun:test is provided at runtime by Bun (no @types/bun in package.json)
import { describe, expect, test } from 'bun:test';
import {
  ElectronBridgeProvider,
  MockDropoutProvider,
  createDropoutProvider,
  formatDuration,
  formatRemaining,
  type StorageLike,
} from '@/adapters';
import {
  AUTH_STORAGE_KEY,
  MY_LIST_STORAGE_KEY,
  PROGRESS_STORAGE_KEY,
} from '@/adapters/mockProvider';
import type { DropoutElectronBridge } from '@/adapters/bridge-types';
import {
  createBackdropArt,
  createPosterArt,
  createThumbnailArt,
} from '@/data/artwork';
import { DEFAULT_MY_LIST_SLUGS, MOCK_CATALOG } from '@/data/mockCatalog';

function createMockStorage(): StorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    dump(): Record<string, string> {
      return Object.fromEntries(map.entries());
    },
  };
}

describe('artwork generator & mock catalog integrity', () => {
  test('generates self-contained URI-encoded SVG data URIs with XML escaping', () => {
    const poster = createPosterArt({
      title: 'Um, Actually & Friends',
      subtitle: 'Trivia <100%>',
      categoryLabel: 'Game Show',
      accentColor: '#FF384C',
      secondaryColor: '#FEE402',
      motif: 'trivia-buzzer',
      badge: 'New',
    });
    const thumb = createThumbnailArt({
      seriesTitle: 'Smartypants',
      episodeTitle: "Society's Boldest Takes",
      seasonNumber: 2,
      episodeNumber: 2,
      accentColor: '#10D98C',
      secondaryColor: '#FEE402',
      motif: 'lecture-podium',
    });
    const backdrop = createBackdropArt({
      title: 'Game Changer',
      tagline: 'The only game show where the game changes every show.',
      accentColor: '#FEE402',
      secondaryColor: '#FF6B1A',
      motif: 'stage-lights',
    });

    for (const uri of [poster, thumb, backdrop]) {
      expect(uri.startsWith('data:image/svg+xml;utf8,')).toBe(true);
      const decoded = decodeURIComponent(uri.replace('data:image/svg+xml;utf8,', ''));
      expect(decoded).toContain('<svg');
      expect(decoded).toContain('</svg>');
      const withoutXmlns = decoded.replace('xmlns="http://www.w3.org/2000/svg"', '');
      expect(withoutXmlns).not.toContain('http://');
      expect(withoutXmlns).not.toContain('https://');
    }

    const decodedPoster = decodeURIComponent(poster.replace('data:image/svg+xml;utf8,', ''));
    expect(decodedPoster).toContain('&amp;');
    expect(decodedPoster).toContain('DROPOUT');
    expect(decodedPoster).not.toContain('Trivia &lt;100%&gt;');
    expect(decodedPoster).not.toContain('rx="14"');
    expect(decodedPoster).not.toContain('height="6"');

    const decodedThumb = decodeURIComponent(thumb.replace('data:image/svg+xml;utf8,', ''));
    expect(decodedThumb).not.toContain('<text');
    expect(decodedThumb).not.toContain('S2 E2');
    expect(decodedThumb).not.toContain('width="8" height="360"');
    expect(decodedThumb).not.toContain('SMARTYPANTS');
    expect(decodedThumb).not.toContain('Boldest Takes');

    const decodedBackdrop = decodeURIComponent(backdrop.replace('data:image/svg+xml;utf8,', ''));
    expect(decodedBackdrop).not.toContain('<text');

    const d20Backdrop = createBackdropArt({
      title: 'Dimension 20',
      tagline: 'Roll for initiative',
      accentColor: '#9B5CFF',
      secondaryColor: '#FFD166',
      motif: 'd20-cosmos',
    });
    expect(decodeURIComponent(d20Backdrop.replace('data:image/svg+xml;utf8,', ''))).not.toContain(
      '<text'
    );
  });

  test('catalog contains all 9 iconic Dropout series with valid URLs and SVG art', () => {
    expect(MOCK_CATALOG.length).toBe(9);

    const slugs = MOCK_CATALOG.map((s) => s.slug);
    expect(slugs).toEqual([
      'game-changer',
      'dimension-20',
      'make-some-noise',
      'very-important-people',
      'um-actually',
      'smartypants',
      'gastronauts',
      'breaking-news',
      'play-it-by-ear',
    ]);

    for (const series of MOCK_CATALOG) {
      expect(series.posterUrl.startsWith('data:image/svg+xml;utf8,')).toBe(true);
      expect(series.backdropUrl.startsWith('data:image/svg+xml;utf8,')).toBe(true);
      expect(series.seasons.length).toBeGreaterThanOrEqual(1);

      for (const season of series.seasons) {
        expect(season.episodes.length).toBeGreaterThanOrEqual(2);
        for (const ep of season.episodes) {
          expect(ep.thumbnailUrl.startsWith('data:image/svg+xml;utf8,')).toBe(true);
          expect(ep.dropoutUrl).toBe(
            `https://www.dropout.tv/${series.slug}/season:${season.number}/videos/${ep.id}`
          );
          expect(ep.durationSeconds).toBeGreaterThan(0);
          expect(ep.releaseDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        }
      }
    }

    const d20 = MOCK_CATALOG.find((s) => s.slug === 'dimension-20');
    expect(d20).toBeDefined();
    expect(d20?.seasons.map((s) => s.title)).toEqual([
      'Fantasy High: Junior Year',
      'Never Stop Blowing Up',
    ]);
    for (const season of d20!.seasons) {
      for (const ep of season.episodes) {
        expect(ep.durationSeconds).toBeGreaterThanOrEqual(5400);
        expect(ep.durationSeconds).toBeLessThanOrEqual(7200);
      }
    }
  });
});

describe('MockDropoutProvider shelves & progress persistence', () => {
  test('returns curated 10-foot shelves in expected order and aspect ratios', async () => {
    const provider = new MockDropoutProvider({ storage: createMockStorage() });
    const shelves = await provider.getHomeShelves();

    expect(shelves.map((s) => s.id)).toEqual([
      'continue-watching',
      'recommended-episodes',
      'recent-uploads',
      'dimension-20',
      'popular-series',
      'game-shows-improv',
    ]);

    const continueShelf = shelves[0];
    expect(continueShelf.title).toBe('Continue Watching');
    expect(continueShelf.cardAspect).toBe('landscape');
    expect(continueShelf.items.length).toBe(4);
    for (const item of continueShelf.items) {
      expect(item.type).toBe('episode');
      expect(item.progressPercent).toBeGreaterThan(0);
      expect(item.progressPercent).toBeLessThan(95);
      expect(item.remainingLabel).toContain('left');
      expect(item.episode).toBeDefined();
      expect(item.series).toBeDefined();
    }

    const recommendedShelf = shelves[1];
    expect(recommendedShelf.title).toBe('Recommended Episodes');
    expect(recommendedShelf.cardAspect).toBe('landscape');
    expect(recommendedShelf.items.length).toBe(9);
    expect(recommendedShelf.items.every((item) => item.type === 'episode')).toBe(true);
    expect(recommendedShelf.items.some((item) => item.badge === undefined)).toBe(true);

    const recentShelf = shelves[2];
    expect(recentShelf.title).toBe('Recent Uploads');
    expect(recentShelf.cardAspect).toBe('landscape');
    expect(recentShelf.items.length).toBe(10);
    expect(recentShelf.items.every((item) => item.type === 'episode')).toBe(true);
    for (let i = 1; i < recentShelf.items.length; i += 1) {
      const prevDate = recentShelf.items[i - 1].episode!.releaseDate;
      const currDate = recentShelf.items[i].episode!.releaseDate;
      expect(prevDate >= currDate).toBe(true);
    }
    expect(recentShelf.items.some((item) => item.badge === 'NEW')).toBe(true);

    const d20Shelf = shelves[3];
    expect(d20Shelf.title).toBe('Dimension 20');
    expect(d20Shelf.cardAspect).toBe('landscape');
    expect(d20Shelf.items.length).toBeGreaterThanOrEqual(6);
    expect(
      d20Shelf.items.every((item) => item.type === 'episode' && item.seriesSlug === 'dimension-20')
    ).toBe(true);

    const popularShelf = shelves[4];
    expect(popularShelf.title).toBe('Popular Series');
    expect(popularShelf.cardAspect).toBe('poster');
    expect(popularShelf.items.length).toBe(9);

    const gameImprovShelf = shelves[5];
    expect(gameImprovShelf.title).toBe('Game Shows & Improv');
    expect(gameImprovShelf.cardAspect).toBe('landscape');
    expect(gameImprovShelf.items.length).toBeGreaterThanOrEqual(5);
  });

  test('persists watch progress across instances and hides Continue Watching when empty', async () => {
    const storage = createMockStorage();
    const providerA = new MockDropoutProvider({ storage });

    // Save new progress on an unwatched episode
    await providerA.saveWatchProgress('bingo', 900);
    expect(storage.getItem(PROGRESS_STORAGE_KEY)).not.toBeNull();

    // Fresh instance reading the same storage should pick up saved progress
    const providerB = new MockDropoutProvider({ storage });
    const continueList = await providerB.getContinueWatching();
    expect(continueList[0]?.id).toBe('bingo');
    expect(continueList[0]?.watchedSeconds).toBe(900);

    // Completing all in-progress episodes removes Continue Watching shelf
    for (const ep of continueList) {
      await providerB.saveWatchProgress(ep.id, ep.durationSeconds);
    }

    const afterClear = await providerB.getContinueWatching();
    expect(afterClear.length).toBe(0);

    const shelves = await providerB.getHomeShelves();
    expect(shelves.some((s) => s.id === 'continue-watching')).toBe(false);
    expect(shelves[0]?.id).toBe('recommended-episodes');
  });

  test('clamps watch progress to valid bounds', async () => {
    const provider = new MockDropoutProvider({ storage: createMockStorage() });
    await provider.saveWatchProgress('sam-says-2', -120);
    let source = await provider.getPlaybackSource('sam-says-2');
    expect(source?.episode.watchedSeconds).toBe(0);
    expect(source?.resumeSeconds).toBe(0);

    await provider.saveWatchProgress('sam-says-2', 999999);
    source = await provider.getPlaybackSource('sam-says-2');
    expect(source?.episode.watchedSeconds).toBe(source?.episode.durationSeconds);
    expect(source?.resumeSeconds).toBe(0);
  });
});

describe('MockDropoutProvider My List, search, playback, and auth', () => {
  test('pre-seeds My List with 3 flagship shows and persists toggles', async () => {
    const storage = createMockStorage();
    const provider = new MockDropoutProvider({ storage });

    const initial = await provider.getMyListSlugs();
    expect(initial).toEqual([...DEFAULT_MY_LIST_SLUGS]);
    expect(initial.length).toBe(3);

    // Add a new show
    const afterAdd = await provider.toggleMyList('gastronauts');
    expect(afterAdd[0]).toBe('gastronauts');
    expect(afterAdd.length).toBe(4);
    expect(storage.getItem(MY_LIST_STORAGE_KEY)).toContain('gastronauts');

    // Remove an existing show
    const afterRemove = await provider.toggleMyList('dimension-20');
    expect(afterRemove).not.toContain('dimension-20');
    expect(afterRemove.length).toBe(3);

    // Persists across instances
    const reloaded = new MockDropoutProvider({ storage });
    expect(await reloaded.getMyListSlugs()).toEqual(afterRemove);
  });

  test('searches series and episodes across titles, cast, and episode codes', async () => {
    const provider = new MockDropoutProvider({ storage: createMockStorage() });

    const empty = await provider.search('   ');
    expect(empty.query).toBe('');
    expect(empty.series.length).toBe(6);
    expect(empty.series[0]?.slug).toBe('game-changer');
    expect(empty.episodes).toEqual([]);

    const byTitle = await provider.search('Game Changer');
    expect(byTitle.series[0]?.slug).toBe('game-changer');
    expect(byTitle.episodes.length).toBe(6);

    const byCast = await provider.search('Vic Michaelis');
    expect(byCast.series.some((s) => s.slug === 'very-important-people')).toBe(true);

    const byEpisode = await provider.search('Tommy Shriggly');
    expect(byEpisode.episodes.map((e) => e.id)).toContain('tommy-shriggly');

    const byCode = await provider.search('s6e1');
    expect(byCode.episodes.map((e) => e.id)).toContain('second-place');
  });

  test('resolves playback source with resumeSeconds and nextEpisode chaining across seasons', async () => {
    const provider = new MockDropoutProvider({ storage: createMockStorage() });

    // Within-season chaining
    const s5e1 = await provider.getPlaybackSource('sam-says-2');
    expect(s5e1).not.toBeNull();
    expect(s5e1?.series.slug).toBe('game-changer');
    expect(s5e1?.embedUrl).toBe('https://www.dropout.tv/game-changer/season:5/videos/sam-says-2');
    expect(s5e1?.captionsAvailable).toEqual(['English (CC)', 'English (SDH)']);
    expect(s5e1?.qualities).toEqual(['Auto (1080p)', '1080p', '720p', '480p']);
    expect(s5e1?.resumeSeconds).toBe(0);
    expect(s5e1?.previousEpisode).toBeNull();
    expect(s5e1?.nextEpisode?.id).toBe('karaoke-night');

    // Cross-season chaining (S5E3 -> S6E1 and S6E1 -> S5E3 backward)
    const s5e3 = await provider.getPlaybackSource('escape-the-greenroom');
    expect(s5e3?.previousEpisode?.id).toBe('karaoke-night');
    expect(s5e3?.nextEpisode?.id).toBe('second-place');
    expect(s5e3?.nextEpisode?.seasonNumber).toBe(6);

    // Partially watched episode exposes resumeSeconds and previousEpisode across seasons
    const s6e1 = await provider.getPlaybackSource('second-place');
    expect(s6e1?.resumeSeconds).toBe(1185);
    expect(s6e1?.previousEpisode?.id).toBe('escape-the-greenroom');
    expect(s6e1?.previousEpisode?.seasonNumber).toBe(5);
    expect(s6e1?.nextEpisode?.id).toBe('bingo');

    // Final episode of final season has null nextEpisode
    const s6e3 = await provider.getPlaybackSource('deja-vu');
    expect(s6e3?.nextEpisode).toBeNull();

    // Unknown episode returns null
    expect(await provider.getPlaybackSource('does-not-exist')).toBeNull();
  });

  test('supports default mock auth session, sign-out, and magic-link sign-in', async () => {
    const storage = createMockStorage();
    const provider = new MockDropoutProvider({ storage });

    const initial = await provider.getAuthSession();
    expect(initial.authenticated).toBe(true);
    expect(initial.mode).toBe('mock');
    expect(initial.email).toBe('demo@dropout.tv');
    expect(initial.subscriptionStatus).toBe('active');

    const signedOut = await provider.signOut();
    expect(signedOut.authenticated).toBe(false);
    expect(signedOut.email).toBeNull();
    expect(signedOut.subscriptionStatus).toBe('signed-out');
    expect(storage.getItem(AUTH_STORAGE_KEY)).toContain('"authenticated":false');

    const invalid = await provider.requestMagicLinkSignIn('not-an-email');
    expect(invalid.ok).toBe(false);
    expect((await provider.getAuthSession()).authenticated).toBe(false);

    const valid = await provider.requestMagicLinkSignIn('Sam.Reich@Dropout.tv');
    expect(valid.ok).toBe(true);

    const reloaded = new MockDropoutProvider({ storage });
    const restored = await reloaded.getAuthSession();
    expect(restored.authenticated).toBe(true);
    expect(restored.mode).toBe('mock');
    expect(restored.email).toBe('sam.reich@dropout.tv');
    expect(restored.displayName).toBe('Sam Reich');
    expect(restored.subscriptionStatus).toBe('active');
  });
});

describe('ElectronBridgeProvider, factory, and formatting helpers', () => {
  test('createDropoutProvider defaults to MockDropoutProvider when no bridge is present', () => {
    const provider = createDropoutProvider();
    expect(provider.id).toBe('mock');
  });

  test('ElectronBridgeProvider delegates calls cleanly to DropoutElectronBridge', async () => {
    const mockProvider = new MockDropoutProvider({ storage: createMockStorage() });
    const savedCalls: Array<{ id: string; seconds: number }> = [];

    const fakeBridge: DropoutElectronBridge = {
      platform: 'steamos',
      version: '0.1.0',
      auth: {
        getSession: () => mockProvider.getAuthSession(),
        openSignInFlow: async (email) => ({
          authenticated: Boolean(email),
          mode: 'live',
          email: email ?? null,
          displayName: email ? 'Steam Deck User' : null,
          subscriptionStatus: email ? 'active' : 'signed-out',
        }),
        signOut: () => mockProvider.signOut(),
      },
      catalog: {
        getFeaturedSeries: () => mockProvider.getFeaturedSeries(),
        getHomeShelves: () => mockProvider.getHomeShelves(),
        getAllSeries: () => mockProvider.getAllSeries(),
        getSeriesBySlug: (slug) => mockProvider.getSeriesBySlug(slug),
        getContinueWatching: () => mockProvider.getContinueWatching(),
        getMyListSlugs: () => mockProvider.getMyListSlugs(),
        toggleMyList: (slug) => mockProvider.toggleMyList(slug),
        search: (q) => mockProvider.search(q),
      },
      player: {
        getPlaybackSource: (id) => mockProvider.getPlaybackSource(id),
        saveWatchProgress: async (id, seconds) => {
          savedCalls.push({ id, seconds });
          await mockProvider.saveWatchProgress(id, seconds);
        },
        sendCommand: async () => {},
      },
      app: {
        reload: () => {},
        quit: () => {},
        toggleFullscreen: async () => true,
      },
    };

    const electronProvider = new ElectronBridgeProvider(fakeBridge);
    expect(electronProvider.id).toBe('electron');
    expect(electronProvider.label).toContain('steamos');

    const featured = await electronProvider.getFeaturedSeries();
    expect(featured.slug).toBe('game-changer');

    const signInOk = await electronProvider.requestMagicLinkSignIn('deck@dropout.tv');
    expect(signInOk.ok).toBe(true);
    expect(signInOk.message).toContain('deck@dropout.tv');

    const signInCancelled = await electronProvider.requestMagicLinkSignIn('');
    expect(signInCancelled.ok).toBe(false);

    await electronProvider.saveWatchProgress('bingo', 420);
    expect(savedCalls).toEqual([{ id: 'bingo', seconds: 420 }]);
  });

  test('formatDuration and formatRemaining format runtimes cleanly', () => {
    expect(formatDuration(0)).toBe('0m');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(1860)).toBe('31m');
    expect(formatDuration(3600)).toBe('1h');
    expect(formatDuration(6720)).toBe('1h 52m');

    expect(formatRemaining(2280, 1185)).toBe('18m left');
    expect(formatRemaining(6720, 3420)).toBe('55m left');
    expect(formatRemaining(100, 75)).toBe('1m left');
    expect(formatRemaining(100, 100)).toBe('Watched');
  });
});
