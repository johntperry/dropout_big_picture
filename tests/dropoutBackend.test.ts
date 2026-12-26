// @ts-ignore — bun:test is provided at runtime by Bun
import { describe, expect, test } from 'bun:test';
import {
  DropoutSessionManager,
  parseCollectionIdFromHtml,
  parseDropoutBrowseBootstrap,
  parseEpisodeEmbedConfig,
  type FetchLike,
} from '../electron/dropoutSession';
import {
  DropoutCatalogService,
  MemoryProgressStore,
  inferContentCategory,
  mapSearchEntityToEpisode,
  mapSearchEntityToSeries,
  mapVhxCollectionToSeries,
  mapVhxVideoToEpisode,
} from '../electron/dropoutCatalog';
import {
  buildPlayerCaptionCss,
  buildPlayerChromeHideCss,
  isAllowedPlayerEmbedUrl,
} from '../electron/dropoutPlayer';

function makeBrowseHtml(options: {
  authenticated?: boolean;
  subscribed?: boolean;
  userId?: number | null;
  email?: string | null;
  name?: string | null;
  token?: string;
} = {}): string {
  const {
    authenticated = false,
    subscribed = false,
    userId = null,
    email = null,
    name = null,
    token = 'jwt.test.token',
  } = options;

  const props = JSON.stringify({
    authenticated,
    user_subscribed: subscribed,
    user_id: userId,
    site_id: 36348,
    hub_id: 1221449,
    product: 28599,
    api_v1_url: 'https://api.vhx.tv',
    api_v2_url: 'https://api.vhx.com',
    rows: {
      _links: { next: { href: null } },
      _embedded: {
        items: [
          {
            name: 'Featured',
            slug: 'featured',
            items_count: 2,
            is_featured: true,
            is_automatic: false,
            thumbnail_type: 'aspect_ratio_2_3',
            _links: {
              items: {
                href: 'https://api.vhx.tv/collections/239413/items?include_embedded=true&product=https%3A%2F%2Fapi.vhx.tv%2Fproducts%2F28599',
              },
              collection_page: { href: 'https://watch.dropout.tv/featured' },
            },
          },
          {
            name: 'All Series',
            slug: 'all-series',
            items_count: 2,
            is_featured: false,
            is_automatic: false,
            thumbnail_type: 'aspect_ratio_16_9',
            _links: {
              items: {
                href: 'https://api.vhx.tv/collections/243176/items?include_embedded=true&product=https%3A%2F%2Fapi.vhx.tv%2Fproducts%2F28599',
              },
              collection_page: { href: 'https://watch.dropout.tv/series' },
            },
          },
        ],
      },
    },
  }).replace(/"/g, '&quot;');

  return `<!doctype html><html><head>
    <meta name="csrf-token" content="csrf-abc-123" />
    <script>
      window._current_user = ${JSON.stringify({ id: userId, email, name })};
      window.VHX = { config: {
        api_url: "https://api.vhx.tv",
        api_v2_url: "https://api.vhx.com",
        token: "${token}",
        token_expires_in: "7200000",
        user_has_subscription: "${subscribed ? 'true' : 'false'}"
      }};
    </script>
  </head><body>
    <div id="browse-component" data-props="${props}"></div>
  </body></html>`;
}

describe('Dropout session HTML parsers & player URL guard', () => {
  test('parses unauthenticated public browse bootstrap', () => {
    const state = parseDropoutBrowseBootstrap(makeBrowseHtml());
    expect(state.session.authenticated).toBe(false);
    expect(state.session.mode).toBe('live');
    expect(state.session.subscriptionStatus).toBe('signed-out');
    expect(state.token).toBe('jwt.test.token');
    expect(state.siteId).toBe(36348);
    expect(state.productId).toBe(28599);
    expect(state.csrfToken).toBe('csrf-abc-123');
    expect(state.hubRows.map((r) => r.slug)).toEqual(['featured', 'all-series']);
  });

  test('parses authenticated active subscriber bootstrap', () => {
    const state = parseDropoutBrowseBootstrap(
      makeBrowseHtml({
        authenticated: true,
        subscribed: true,
        userId: 99123,
        email: 'sam.reich@dropout.tv',
        name: 'Sam Reich',
      })
    );
    expect(state.session).toEqual({
      authenticated: true,
      mode: 'live',
      email: 'sam.reich@dropout.tv',
      displayName: 'Sam Reich',
      subscriptionStatus: 'active',
    });
    expect(state.userId).toBe(99123);
    expect(state.userHasSubscription).toBe(true);
  });

  test('parses episode embed URL and collection ID from watch HTML', () => {
    const watchHtml = `
      <script>
        window.COMMENTABLE_ID = 3998348;
        window.Page = {"PROPERTIES":{"COLLECTION_ID":121093}};
        window.VHX = { config: {
          embed_url: "https://embed.vhx.tv/videos/3998348?api=1&amp;autoplay=1&amp;collection_id=1494640&amp;vimeo=1",
          user_has_subscription: "true"
        }};
      </script>
    `;
    const embed = parseEpisodeEmbedConfig(watchHtml);
    expect(embed.embedUrl).toBe(
      'https://embed.vhx.tv/videos/3998348?api=1&autoplay=1&collection_id=1494640&vimeo=1'
    );
    expect(embed.videoId).toBe(3998348);
    expect(embed.collectionId).toBe(1494640);
    expect(embed.userHasSubscription).toBe(true);
    expect(parseCollectionIdFromHtml(watchHtml)).toBe(121093);
  });

  test('restricts embedded webview player URLs strictly to official Dropout/Vimeo HTTPS hosts', () => {
    expect(isAllowedPlayerEmbedUrl('https://embed.vhx.tv/videos/3998348?api=1&vimeo=1')).toBe(true);
    expect(isAllowedPlayerEmbedUrl('https://watch.dropout.tv/game-changer')).toBe(true);
    expect(isAllowedPlayerEmbedUrl('https://player.vimeo.com/video/12345')).toBe(true);

    expect(isAllowedPlayerEmbedUrl('http://embed.vhx.tv/videos/3998348')).toBe(false);
    expect(isAllowedPlayerEmbedUrl('https://evil.example.com/videos/1')).toBe(false);
    expect(isAllowedPlayerEmbedUrl('file:///etc/passwd')).toBe(false);
    expect(isAllowedPlayerEmbedUrl('javascript:alert(1)')).toBe(false);
  });

  test('builds Vimeo chrome-hide and HUD-aware caption CSS across classic and modern selectors', () => {
    const chromeCss = buildPlayerChromeHideCss();
    expect(chromeCss).toContain('.vp-controls-wrapper');
    expect(chromeCss).toContain('[data-play-button]');
    expect(chromeCss).toContain('PlayButton_module');
    expect(chromeCss).toContain('display: none !important');

    const raisedCss = buildPlayerCaptionCss('large', true);
    expect(raisedCss).toContain('calc(100% * 1.25)');
    expect(raisedCss).toContain('clamp(140px, 18vh, 198px)');
    expect(raisedCss).toContain('video::-webkit-media-text-track-container');

    const restingCss = buildPlayerCaptionCss('medium', false);
    expect(restingCss).toContain('calc(100% * 1)');
    expect(restingCss).toContain('translate: 0 0px !important');
    expect(restingCss).toContain('transform: translateY(0px) !important');
  });
});

describe('DropoutCatalogService mappers and live API delegation', () => {
  test('infers Dropout content categories accurately', () => {
    expect(inferContentCategory('Dimension 20', 'dimension-20')).toBe('actual-play');
    expect(inferContentCategory('Game Changer', 'game-changer')).toBe('game-show');
    expect(inferContentCategory('Make Some Noise', 'make-some-noise')).toBe('improv');
    expect(inferContentCategory('Smartypants', 'smartypants')).toBe('talk-show');
    expect(inferContentCategory('Gastronauts', 'gastronauts')).toBe('cooking');
    expect(inferContentCategory('Breaking News', 'breaking-news')).toBe('comedy');
  });

  test('maps VHX collection, video, and search entities into frontend catalog contracts', () => {
    const series = mapVhxCollectionToSeries({
      id: 121093,
      type: 'series',
      name: 'Game Changer',
      slug: 'game-changer',
      short_description: 'A new game every episode.',
      seasons_count: 8,
      created_at: '2019-09-18T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      additional_images: {
        aspect_ratio_2_3: { medium: 'https://img.example/poster.jpg' },
        aspect_ratio_16_9_background: { large: 'https://img.example/bg.jpg' },
      },
    });
    expect(series.slug).toBe('game-changer');
    expect(series.posterUrl).toBe('https://img.example/poster.jpg');
    expect(series.backdropUrl).toBe('https://img.example/bg.jpg');
    expect(series.yearRange).toBe('2019–2026');

    const ep = mapVhxVideoToEpisode(
      {
        id: 3998348,
        title: 'Rulette 2',
        duration: { seconds: 2400 },
        episode_number: 2,
        metadata: { series_name: 'Game Changer', season_number: 8 },
        thumbnail: { medium: 'https://img.example/ep.jpg' },
        _links: { video_page: { href: 'https://watch.dropout.tv/game-changer/season:8/videos/rulette-2' } },
      },
      { localWatchedSeconds: 600 }
    );
    expect(ep.id).toBe('3998348');
    expect(ep.seriesSlug).toBe('game-changer');
    expect(ep.watchedSeconds).toBe(600);
    expect(ep.seasonNumber).toBe(8);
    expect(ep.episodeNumber).toBe(2);

    const searchSeries = mapSearchEntityToSeries({
      entity_type: 'collection',
      entity: { id: 955941, name: 'Very Important People', slug: 'very-important-people', seasons_count: 4 },
    });
    expect(searchSeries?.category).toBe('improv');

    const searchEp = mapSearchEntityToEpisode({
      entity_type: 'video',
      entity: { id: 4049580, title: 'Tommy Shriggly', duration: 1500, page_url: 'https://watch.dropout.tv/very-important-people/season:1/videos/tommy-shriggly' },
    });
    expect(searchEp?.id).toBe('4049580');
    expect(searchEp?.seriesSlug).toBe('very-important-people');
  });

  test('executes end-to-end catalog, watchlist, search, progress, and playback source flows', async () => {
    const requests: Array<{ method: string; url: string }> = [];
    let watchlistIds = [121093];

    const fakeFetch: FetchLike = async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      requests.push({ method, url });

      if (url === 'https://watch.dropout.tv/browse') {
        return new Response(
          makeBrowseHtml({
            authenticated: true,
            subscribed: true,
            userId: 500,
            email: 'fan@dropout.tv',
            name: 'Dropout Fan',
          }),
          { status: 200, headers: { 'content-type': 'text/html' } }
        );
      }

      if (url.includes('/collections/243176/items') || url.includes('/collections/239413/items')) {
        return Response.json({
          _embedded: {
            items: [
              {
                id: 121093,
                type: 'series',
                name: 'Game Changer',
                slug: 'game-changer',
                seasons_count: 1,
                thumbnail: { large: 'https://img.example/gc.jpg' },
              },
              {
                id: 721599,
                type: 'series',
                name: 'Make Some Noise',
                slug: 'make-some-noise',
                seasons_count: 5,
                thumbnail: { large: 'https://img.example/msn.jpg' },
              },
            ],
          },
        });
      }

      if (url.includes('/collections/121093/items')) {
        return Response.json({
          _embedded: {
            items: [
              {
                id: 1494640,
                type: 'season',
                name: 'Season 8',
                season_number: 8,
                _links: { items: { href: 'https://api.vhx.tv/collections/1494640/items' } },
              },
            ],
          },
        });
      }

      if (url.includes('/collections/121093?')) {
        return Response.json({
          id: 121093,
          type: 'series',
          name: 'Game Changer',
          slug: 'game-changer',
          seasons_count: 1,
          thumbnail: { large: 'https://img.example/gc.jpg' },
        });
      }

      if (url.includes('/collections/1494640/items')) {
        return Response.json({
          _embedded: {
            items: [
              {
                id: 3998348,
                type: 'video',
                title: 'Episode One',
                duration: { seconds: 2400 },
                episode_number: 1,
                tracks: { subtitles: [{ language: 'English' }] },
                _links: {
                  video_page: {
                    href: 'https://watch.dropout.tv/game-changer/season:8/videos/ep-1',
                  },
                },
              },
              {
                id: 3998349,
                type: 'video',
                title: 'Episode Two',
                duration: { seconds: 2500 },
                episode_number: 2,
                _links: {
                  video_page: {
                    href: 'https://watch.dropout.tv/game-changer/season:8/videos/ep-2',
                  },
                },
              },
            ],
          },
        });
      }

      if (url.includes('/videos/3998348')) {
        return Response.json({
          id: 3998348,
          type: 'video',
          title: 'Episode One',
          duration: { seconds: 2400 },
          episode_number: 1,
          metadata: { series_name: 'Game Changer', season_number: 8 },
          tracks: { subtitles: [{ language: 'English' }] },
          _links: {
            video_page: {
              href: 'https://watch.dropout.tv/game-changer/season:8/videos/ep-1',
            },
          },
        });
      }

      if (url === 'https://watch.dropout.tv/game-changer/season:8/videos/ep-1') {
        return new Response(
          `window.VHX = { config: { embed_url: "https://embed.vhx.tv/videos/3998348?api=1&amp;autoplay=1&amp;vimeo=1", user_has_subscription: "true" } };`,
          { status: 200 }
        );
      }

      if (url.includes('/watching')) {
        return Response.json({ items: [] });
      }

      if (url.includes('/me/watchlist') && method === 'GET') {
        return Response.json({
          _embedded: {
            items: watchlistIds.map((id) => ({
              id,
              slug: id === 121093 ? 'game-changer' : 'make-some-noise',
            })),
          },
        });
      }

      if (url.includes('/me/watchlist') && method === 'PUT') {
        watchlistIds = [721599, ...watchlistIds];
        return new Response(null, { status: 204 });
      }

      if (url.includes('/me/watchlist') && method === 'DELETE') {
        watchlistIds = watchlistIds.filter((id) => id !== 121093);
        return new Response(null, { status: 204 });
      }

      if (url.includes('/v2/sites/36348/search')) {
        return Response.json({
          results: [
            {
              entity_type: 'collection',
              entity: { id: 121093, name: 'Game Changer', slug: 'game-changer', seasons_count: 8 },
            },
            {
              entity_type: 'video',
              entity: { id: 3998348, title: 'Episode One', duration: 2400, page_url: 'https://watch.dropout.tv/game-changer/season:8/videos/ep-1' },
            },
          ],
        });
      }

      return new Response('Not found', { status: 404 });
    };

    const sessionManager = new DropoutSessionManager(fakeFetch);
    const progressStore = new MemoryProgressStore();
    const catalog = new DropoutCatalogService(sessionManager, progressStore);

    const allSeries = await catalog.getAllSeries();
    expect(allSeries.map((s) => s.slug)).toEqual(['game-changer', 'make-some-noise']);

    const shelves = await catalog.getHomeShelves();
    expect(shelves.length).toBe(1);
    expect(shelves[0]?.title).toBe('Featured');

    const gc = await catalog.getSeriesBySlug('game-changer');
    expect(gc?.seasons.length).toBe(1);
    expect(gc?.seasons[0]?.episodes.map((e) => e.id)).toEqual(['3998348', '3998349']);

    // Save watch progress and verify Continue Watching & PlaybackSource resumeSeconds
    await catalog.saveWatchProgress('3998348', 420);
    const continueEps = await catalog.getContinueWatching();
    expect(continueEps.map((e) => e.id)).toEqual(['3998348']);
    expect(continueEps[0]?.watchedSeconds).toBe(420);

    const playback = await catalog.getPlaybackSource('3998348');
    expect(playback).not.toBeNull();
    expect(playback?.embedUrl).toBe(
      'https://embed.vhx.tv/videos/3998348?api=1&autoplay=1&vimeo=1'
    );
    expect(playback?.resumeSeconds).toBe(420);
    expect(playback?.nextEpisode?.id).toBe('3998349');
    expect(playback?.captionsAvailable).toEqual(['English']);

    // Watchlist GET, PUT, DELETE
    expect(await catalog.getMyListSlugs()).toEqual(['game-changer']);
    expect(await catalog.toggleMyList('make-some-noise')).toEqual([
      'make-some-noise',
      'game-changer',
    ]);
    expect(await catalog.toggleMyList('game-changer')).toEqual(['make-some-noise']);
    expect(requests.some((r) => r.method === 'PUT' && r.url.includes('/me/watchlist'))).toBe(true);
    expect(requests.some((r) => r.method === 'DELETE' && r.url.includes('/me/watchlist'))).toBe(true);

    // Search
    const searchRes = await catalog.search('Game Changer');
    expect(searchRes.series[0]?.slug).toBe('game-changer');
    expect(searchRes.episodes[0]?.id).toBe('3998348');
  });
});
