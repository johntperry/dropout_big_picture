import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDropoutProvider } from '@/adapters';
import {
  clampIndex,
  getGlyphLabels,
  getInputManager,
  moveGridIndex,
  useAppSettings,
  useFocusMemory,
  useInputActions,
} from '@/navigation';
import type {
  AuthSession,
  CaptionSize,
  DisplayScale,
  Episode,
  GlyphStyle,
  NavSection,
  PlaybackSource,
  SearchResults,
  Series,
  Shelf,
  ShelfItem,
} from '@/types/catalog';
import type {
  FocusZoneId,
  InputAction,
  InputEventPayload,
  InputSource,
} from '@/types/navigation';
import { ControllerHints } from '@/components/ControllerHints';
import { NAV_ITEMS, NavRail } from '@/components/NavRail';
import { KEYBOARD_ROWS, mapOskVerticalCol } from '@/components/OnScreenKeyboard';
import { PlayerOverlay } from '@/components/PlayerOverlay';
import { SETTINGS_ROW_COUNT, SettingsDrawer } from '@/components/SettingsDrawer';
import {
  SIGNED_OUT_ACTION_COUNT,
  SignedOutGate,
} from '@/components/SignedOutGate';
import { SignInModal } from '@/components/SignInModal';
import { BROWSE_CATEGORIES, BrowseView } from '@/views/BrowseView';
import { HomeView } from '@/views/HomeView';
import { MyListView } from '@/views/MyListView';
import { SearchView } from '@/views/SearchView';
import { SeriesDetailView } from '@/views/SeriesDetailView';

const DISPLAY_SCALE_CYCLE: DisplayScale[] = ['auto', 'handheld', 'tv', 'compact'];
const GLYPH_STYLE_CYCLE: GlyphStyle[] = ['steamdeck', 'xbox', 'playstation', 'keyboard'];
const CAPTION_SIZE_CYCLE: CaptionSize[] = ['small', 'medium', 'large', 'xlarge'];

const EMPTY_SEARCH: SearchResults = { query: '', series: [], episodes: [] };

const INITIAL_SESSION: AuthSession =
  typeof window !== 'undefined' && window.dropoutBridge
    ? {
        authenticated: false,
        mode: 'live',
        email: null,
        displayName: null,
        subscriptionStatus: 'signed-out',
      }
    : {
        authenticated: true,
        mode: 'mock',
        email: 'demo@dropout.tv',
        displayName: 'Dropout Member',
        subscriptionStatus: 'active',
      };

function cycleValue<T>(list: readonly T[], current: T, delta: 1 | -1): T {
  const idx = list.indexOf(current);
  const safeIdx = idx === -1 ? 0 : idx;
  return list[(safeIdx + delta + list.length) % list.length];
}

export function App() {
  const provider = useMemo(() => createDropoutProvider(), []);
  const { settings, resolvedDisplayScale, updateSetting } = useAppSettings();
  const focusMemory = useFocusMemory<{ row: number; col: number }>();
  const glyphs = useMemo(() => getGlyphLabels(settings.glyphStyle), [settings.glyphStyle]);

  // Catalog & session state
  const [session, setSession] = useState<AuthSession>(INITIAL_SESSION);
  const [featuredSeries, setFeaturedSeries] = useState<Series | null>(null);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [allSeries, setAllSeries] = useState<Series[]>([]);
  const [continueEpisodes, setContinueEpisodes] = useState<Episode[]>([]);
  const [myListSlugs, setMyListSlugs] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Navigation & View state
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [railIndex, setRailIndex] = useState<number>(1); // 'home'
  const [focusZone, setFocusZone] = useState<FocusZoneId>('shelves');
  const [lastContentZone, setLastContentZone] = useState<FocusZoneId>('shelves');

  // Home state
  const [heroButtonIndex, setHeroButtonIndex] = useState<0 | 1>(0);
  const [shelfRow, setShelfRow] = useState<number>(0);
  const [shelfCol, setShelfCol] = useState<number>(0);

  // Browse / My List state
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [filterIndex, setFilterIndex] = useState<number>(0);
  const [browseGridIndex, setBrowseGridIndex] = useState<number>(0);
  const [myListGridIndex, setMyListGridIndex] = useState<number>(0);

  // Series Detail state
  const [selectedSeries, setSelectedSeries] = useState<Series | null>(null);
  const [detailSeasonIndex, setDetailSeasonIndex] = useState<number>(0);
  const [detailActionIndex, setDetailActionIndex] = useState<number>(0);
  const [detailFocusedSeasonIndex, setDetailFocusedSeasonIndex] = useState<number>(0);
  const [detailEpisodeIndex, setDetailEpisodeIndex] = useState<number>(0);
  const returnFocusRef = useRef<{ section: NavSection; zone: FocusZoneId }>({
    section: 'home',
    zone: 'shelves',
  });

  // Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchResults>(EMPTY_SEARCH);
  const [oskRow, setOskRow] = useState<number>(0);
  const [oskCol, setOskCol] = useState<number>(0);
  const [searchResultIndex, setSearchResultIndex] = useState<number>(0);

  // Overlays & feedback
  const [activePlayback, setActivePlayback] = useState<PlaybackSource | null>(null);
  const [playerAction, setPlayerAction] = useState<{
    action: InputAction;
    source: InputSource;
    repeat: boolean;
    seq: number;
  } | null>(null);
  const actionSeqRef = useRef(0);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsRowIndex, setSettingsRowIndex] = useState(0);
  const [isSignInOpen, setIsSignInOpen] = useState(false);
  const [landingFocusIndex, setLandingFocusIndex] = useState(0);
  const [isLandingSigningIn, setIsLandingSigningIn] = useState(false);
  const [landingAuthError, setLandingAuthError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const authState = await provider.getAuthSession();
      setSession(authState);

      if (!authState.authenticated) {
        setFeaturedSeries(null);
        setShelves([]);
        setAllSeries([]);
        setContinueEpisodes([]);
        setMyListSlugs([]);
        return;
      }

      const [featured, homeShelves, seriesList, continueList, listSlugs] =
        await Promise.all([
          provider.getFeaturedSeries(),
          provider.getHomeShelves(),
          provider.getAllSeries(),
          provider.getContinueWatching(),
          provider.getMyListSlugs(),
        ]);
      setFeaturedSeries(featured);
      setShelves(homeShelves);
      setAllSeries(seriesList);
      setContinueEpisodes(continueList);
      setMyListSlugs(listSlugs);
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'Unable to load Dropout catalog.';
      showToast(detail);
    } finally {
      setLoading(false);
    }
  }, [provider, showToast]);

  const isSignedOutGate = !loading && !session.authenticated;

  const handleExitApp = useCallback(() => {
    if (window.dropoutBridge?.app.quit) {
      window.dropoutBridge.app.quit();
    } else if (window.dropoutShell?.quit) {
      window.dropoutShell.quit();
    } else {
      setIsSettingsOpen(false);
      showToast('Exit Big Picture hooks into Electron / SteamOS Game Mode');
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    const next = await provider.signOut();
    setSession(next);
    setSelectedSeries(null);
    setActivePlayback(null);
    setIsSettingsOpen(false);
    setFeaturedSeries(null);
    setShelves([]);
    setAllSeries([]);
    setContinueEpisodes([]);
    setMyListSlugs([]);
    setLandingFocusIndex(0);
    setLandingAuthError(null);
    showToast('Signed out of Dropout session');
  }, [provider, showToast]);

  const handleLandingSignIn = useCallback(async () => {
    if (isLandingSigningIn) return;
    setLandingAuthError(null);

    if (typeof window !== 'undefined' && window.dropoutBridge) {
      setIsLandingSigningIn(true);
      try {
        const result = await provider.requestMagicLinkSignIn('');
        if (result.ok) {
          setLoading(true);
          await refreshCatalog();
          setActiveSection('home');
          setRailIndex(1);
          setFocusZone('shelves');
          setLastContentZone('shelves');
          showToast(result.message || 'Signed in to Dropout.tv');
        } else {
          setLandingAuthError(
            result.message || 'Sign-in did not complete. Please try again.'
          );
        }
      } catch (error) {
        setLandingAuthError(
          error instanceof Error
            ? error.message
            : 'Unable to open Dropout.tv sign-in window.'
        );
      } finally {
        setIsLandingSigningIn(false);
      }
      return;
    }

    setIsSignInOpen(true);
  }, [isLandingSigningIn, provider, refreshCatalog, showToast]);

  useEffect(() => {
    void refreshCatalog();
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [refreshCatalog]);

  // Live search effect (only when authenticated)
  useEffect(() => {
    if (!session.authenticated) {
      setSearchResults(EMPTY_SEARCH);
      setSearchResultIndex(0);
      return;
    }
    let cancelled = false;
    void provider.search(searchQuery).then((res) => {
      if (!cancelled) {
        setSearchResults(res);
        setSearchResultIndex(0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [provider, searchQuery, session.authenticated]);

  // Derived filtered lists
  const filteredSeries = useMemo(() => {
    if (selectedCategory === 'all') return allSeries;
    return allSeries.filter((s) => s.category === selectedCategory);
  }, [allSeries, selectedCategory]);

  const myListSeries = useMemo(() => {
    const slugSet = new Set(myListSlugs);
    return allSeries.filter((s) => slugSet.has(s.slug));
  }, [allSeries, myListSlugs]);

  const posterColumns = resolvedDisplayScale === 'compact' ? 5 : 4;
  const browseColumns = activeSection === 'continue' ? 3 : posterColumns;
  const myListColumns = posterColumns;

  // Keep selectedSeries synced when catalog refreshes (e.g. after watching an episode)
  useEffect(() => {
    if (!selectedSeries) return;
    const updated = allSeries.find((s) => s.slug === selectedSeries.slug);
    if (updated && (updated.seasons.length > 0 || selectedSeries.seasons.length === 0)) {
      setSelectedSeries(updated);
    }
  }, [allSeries, selectedSeries]);

  // Keep shelfRow/shelfCol in bounds when Continue Watching appears/disappears
  useEffect(() => {
    if (shelves.length === 0) return;
    const clampedRow = clampIndex(shelfRow, shelves.length);
    if (clampedRow !== shelfRow) {
      setShelfRow(clampedRow);
    }
    const items = shelves[clampedRow]?.items ?? [];
    const clampedCol = clampIndex(shelfCol, items.length);
    if (clampedCol !== shelfCol) {
      setShelfCol(clampedCol);
    }
  }, [shelves, shelfRow, shelfCol]);

  const runOnPointerHover = useCallback((fn: () => void) => {
    if (getInputManager().isPointerHoverActive()) {
      fn();
    }
  }, []);

  const enterZone = useCallback((zone: FocusZoneId) => {
    setFocusZone(zone);
    if (zone !== 'rail') {
      setLastContentZone(zone);
    }
  }, []);

  const openSeriesDetail = useCallback(
    async (slug: string) => {
      const cached = allSeries.find((s) => s.slug === slug);
      const series =
        cached && cached.seasons.length > 0
          ? cached
          : (await provider.getSeriesBySlug(slug)) ?? cached ?? null;
      if (!series) return;
      returnFocusRef.current = {
        section: activeSection,
        zone: focusZone === 'rail' ? lastContentZone : focusZone,
      };
      setSelectedSeries(series);
      setDetailSeasonIndex(0);
      setDetailFocusedSeasonIndex(0);
      setDetailActionIndex(0);
      setDetailEpisodeIndex(0);
      enterZone('detail-actions');
    },
    [activeSection, allSeries, enterZone, focusZone, lastContentZone, provider]
  );

  const closeSeriesDetail = useCallback(() => {
    setSelectedSeries(null);
    const restore = returnFocusRef.current;
    setActiveSection(restore.section);
    enterZone(restore.zone);
  }, [enterZone]);

  const startPlayback = useCallback(
    async (episodeId: string) => {
      const source = await provider.getPlaybackSource(episodeId);
      if (!source) {
        showToast('Episode playback source unavailable');
        return;
      }
      setActivePlayback(source);
    },
    [provider, showToast]
  );

  const handleToggleMyList = useCallback(
    async (seriesSlug: string, title?: string) => {
      const wasInList = myListSlugs.includes(seriesSlug);
      const nextSlugs = await provider.toggleMyList(seriesSlug);
      setMyListSlugs(nextSlugs);
      const label = title ?? allSeries.find((s) => s.slug === seriesSlug)?.title ?? 'Show';
      showToast(wasInList ? `Removed "${label}" from My List` : `Added "${label}" to My List`);
    },
    [allSeries, myListSlugs, provider, showToast]
  );

  const handleSaveProgress = useCallback(
    (episodeId: string, seconds: number) => {
      void provider.saveWatchProgress(episodeId, seconds).then(() => refreshCatalog());
    },
    [provider, refreshCatalog]
  );

  const handleSelectNavSection = useCallback(
    (section: NavSection) => {
      const idx = NAV_ITEMS.findIndex((item) => item.id === section);
      if (idx >= 0) setRailIndex(idx);

      if (section === 'settings') {
        setSettingsRowIndex(1);
        setIsSettingsOpen(true);
        return;
      }

      if (section === 'exit') {
        handleExitApp();
        return;
      }

      setSelectedSeries(null);
      setActiveSection(section);

      if (section === 'home') {
        enterZone(shelves.length > 0 ? 'shelves' : 'hero');
      } else if (section === 'series') {
        setBrowseGridIndex(0);
        enterZone('browse-grid');
      } else if (section === 'continue') {
        setBrowseGridIndex(0);
        enterZone('browse-grid');
      } else if (section === 'mylist') {
        setMyListGridIndex(0);
        enterZone('mylist-grid');
      } else if (section === 'search') {
        enterZone('search-keyboard');
      }
    },
    [enterZone, handleExitApp, shelves.length]
  );

  const handleSelectShelfItem = useCallback(
    (item: ShelfItem) => {
      if (item.type === 'episode' && item.episode) {
        void startPlayback(item.episode.id);
      } else {
        void openSeriesDetail(item.seriesSlug);
      }
    },
    [openSeriesDetail, startPlayback]
  );

  const handleHeroPrimary = useCallback(() => {
    const activeShelfItem =
      focusZone === 'shelves' ? shelves[shelfRow]?.items[shelfCol] ?? null : null;
    if (activeShelfItem) {
      handleSelectShelfItem(activeShelfItem);
      return;
    }
    const firstEp = featuredSeries?.seasons[0]?.episodes[0];
    if (firstEp) {
      void startPlayback(firstEp.id);
    } else if (featuredSeries) {
      void openSeriesDetail(featuredSeries.slug);
    }
  }, [featuredSeries, focusZone, handleSelectShelfItem, openSeriesDetail, shelfCol, shelfRow, shelves, startPlayback]);

  const handleHeroSecondary = useCallback(() => {
    if (!featuredSeries) return;
    void openSeriesDetail(featuredSeries.slug);
  }, [featuredSeries, openSeriesDetail]);

  const handlePlaySeriesPrimary = useCallback(() => {
    if (!selectedSeries) return;
    const allEps = selectedSeries.seasons.flatMap((s) => s.episodes);
    const inProgress = allEps.find(
      (ep) => ep.watchedSeconds > 30 && ep.durationSeconds - ep.watchedSeconds > 45
    );
    const target = inProgress ?? selectedSeries.seasons[detailSeasonIndex]?.episodes[0] ?? allEps[0];
    if (target) {
      void startPlayback(target.id);
    }
  }, [detailSeasonIndex, selectedSeries, startPlayback]);

  const handleOskKeyPress = useCallback(
    (key: string) => {
      if (key === 'SPACE') {
        setSearchQuery((q) => `${q} `);
      } else if (key === 'BACK') {
        setSearchQuery((q) => q.slice(0, -1));
      } else if (key === 'CLEAR') {
        setSearchQuery('');
      } else if (key === 'SEARCH') {
        const total = searchResults.series.length + searchResults.episodes.length;
        if (total > 0) {
          setSearchResultIndex(0);
          enterZone('search-results');
        }
      } else {
        setSearchQuery((q) => `${q}${key.toLowerCase()}`);
      }
    },
    [enterZone, searchResults.episodes.length, searchResults.series.length]
  );

  const handleSettingsActivate = useCallback(
    (rowIdx: number, delta: 1 | -1 = 1) => {
      switch (rowIdx) {
        case 0:
          if (session.authenticated) {
            void handleSignOut();
          } else {
            setIsSettingsOpen(false);
            void handleLandingSignIn();
          }
          break;
        case 1:
          updateSetting(
            'displayScale',
            cycleValue(DISPLAY_SCALE_CYCLE, settings.displayScale, delta)
          );
          break;
        case 2:
          updateSetting(
            'glyphStyle',
            cycleValue(GLYPH_STYLE_CYCLE, settings.glyphStyle, delta)
          );
          break;
        case 3:
          updateSetting('autoplayNext', !settings.autoplayNext);
          break;
        case 4:
          updateSetting('captionsDefault', !settings.captionsDefault);
          break;
        case 5:
          updateSetting(
            'captionSize',
            cycleValue(CAPTION_SIZE_CYCLE, settings.captionSize, delta)
          );
          break;
        case 6:
          updateSetting('reducedMotion', !settings.reducedMotion);
          break;
        case 7:
          if (window.dropoutBridge?.app.reload) {
            window.dropoutBridge.app.reload();
          } else if (window.dropoutShell?.reload) {
            window.dropoutShell.reload();
          } else {
            window.location.reload();
          }
          break;
      }
    },
    [
      handleLandingSignIn,
      handleSignOut,
      session.authenticated,
      settings,
      updateSetting,
    ]
  );

  // Unified 10-foot controller & keyboard action router
  const handleInputAction = useCallback(
    (event: InputEventPayload) => {
      const { action } = event;

      // 1. Sign-In Modal captures Back
      if (isSignInOpen) {
        if (action === 'back') {
          setIsSignInOpen(false);
        }
        return;
      }

      // 2. Player Overlay receives all actions cleanly via lastAction prop
      if (activePlayback) {
        actionSeqRef.current += 1;
        setPlayerAction({
          action,
          source: event.source,
          repeat: event.repeat,
          seq: actionSeqRef.current,
        });
        return;
      }

      // 3. Settings Drawer captures input when open
      if (isSettingsOpen) {
        if (action === 'back' || (action === 'menu' && !event.repeat)) {
          setIsSettingsOpen(false);
        } else if (action === 'up') {
          setSettingsRowIndex((i) => clampIndex(i - 1, SETTINGS_ROW_COUNT));
        } else if (action === 'down') {
          setSettingsRowIndex((i) => clampIndex(i + 1, SETTINGS_ROW_COUNT));
        } else if (action === 'select') {
          handleSettingsActivate(settingsRowIndex, 1);
        } else if (action === 'right') {
          if (settingsRowIndex >= 1 && settingsRowIndex <= 6) {
            handleSettingsActivate(settingsRowIndex, 1);
          }
        } else if (action === 'left') {
          if (settingsRowIndex >= 1 && settingsRowIndex <= 6) {
            handleSettingsActivate(settingsRowIndex, -1);
          } else {
            setIsSettingsOpen(false);
          }
        }
        return;
      }

      // 3b. Signed-Out Landing Gate captures all navigation before catalog access
      if (isSignedOutGate) {
        if (action === 'menu' && !event.repeat) {
          setSettingsRowIndex(1);
          setIsSettingsOpen(true);
        } else if (action === 'up') {
          setLandingFocusIndex((i) => (i === 0 ? 0 : 0));
        } else if (action === 'down') {
          setLandingFocusIndex((i) => (i === 0 ? 1 : i));
        } else if (action === 'left') {
          setLandingFocusIndex((i) => clampIndex(i - 1, SIGNED_OUT_ACTION_COUNT));
        } else if (action === 'right') {
          setLandingFocusIndex((i) => clampIndex(i + 1, SIGNED_OUT_ACTION_COUNT));
        } else if (action === 'select') {
          if (landingFocusIndex === 0) {
            void handleLandingSignIn();
          } else if (landingFocusIndex === 1) {
            setSettingsRowIndex(1);
            setIsSettingsOpen(true);
          } else {
            handleExitApp();
          }
        }
        return;
      }

      // 4. Global quick shortcuts (suppress single-letter keyboard 'm' while in Search so typing never opens settings)
      if (
        action === 'menu' &&
        !event.repeat &&
        !(activeSection === 'search' && event.source === 'keyboard')
      ) {
        setSettingsRowIndex(1);
        setIsSettingsOpen(true);
        return;
      }
      if (action === 'search' && activeSection !== 'search') {
        handleSelectNavSection('search');
        return;
      }

      // 5. Left Navigation Rail
      if (focusZone === 'rail') {
        if (action === 'up') {
          setRailIndex((i) => clampIndex(i - 1, NAV_ITEMS.length));
        } else if (action === 'down') {
          setRailIndex((i) => clampIndex(i + 1, NAV_ITEMS.length));
        } else if (action === 'select') {
          const item = NAV_ITEMS[railIndex];
          if (item) handleSelectNavSection(item.id);
        } else if (action === 'right') {
          enterZone(lastContentZone);
        } else if (action === 'back') {
          handleExitApp();
        }
        return;
      }

      // 6. Series Detail View
      if (selectedSeries) {
        const seasons = selectedSeries.seasons;
        const currentSeason = seasons[detailSeasonIndex] ?? seasons[0];
        const episodes = currentSeason?.episodes ?? [];

        if (action === 'back') {
          closeSeriesDetail();
          return;
        }
        if (action === 'tabPrev' && seasons.length > 1) {
          const nextIdx = clampIndex(detailSeasonIndex - 1, seasons.length);
          setDetailSeasonIndex(nextIdx);
          setDetailFocusedSeasonIndex(nextIdx);
          setDetailEpisodeIndex(0);
          return;
        }
        if (action === 'tabNext' && seasons.length > 1) {
          const nextIdx = clampIndex(detailSeasonIndex + 1, seasons.length);
          setDetailSeasonIndex(nextIdx);
          setDetailFocusedSeasonIndex(nextIdx);
          setDetailEpisodeIndex(0);
          return;
        }

        if (focusZone === 'detail-actions') {
          if (action === 'left') {
            if (detailActionIndex === 0) {
              setFocusZone('rail');
            } else {
              setDetailActionIndex((i) => i - 1);
            }
          } else if (action === 'right') {
            setDetailActionIndex((i) => clampIndex(i + 1, 2));
          } else if (action === 'down') {
            if (seasons.length > 1) {
              setDetailFocusedSeasonIndex(detailSeasonIndex);
              enterZone('detail-seasons');
            } else if (episodes.length > 0) {
              enterZone('detail-episodes');
            }
          } else if (action === 'select') {
            if (detailActionIndex === 0) handlePlaySeriesPrimary();
            else void handleToggleMyList(selectedSeries.slug, selectedSeries.title);
          }
          return;
        }

        if (focusZone === 'detail-seasons') {
          if (action === 'left') {
            if (detailFocusedSeasonIndex === 0) {
              setFocusZone('rail');
            } else {
              setDetailFocusedSeasonIndex((i) => i - 1);
            }
          } else if (action === 'right') {
            setDetailFocusedSeasonIndex((i) => clampIndex(i + 1, seasons.length));
          } else if (action === 'up') {
            enterZone('detail-actions');
          } else if (action === 'down' && episodes.length > 0) {
            enterZone('detail-episodes');
          } else if (action === 'select') {
            setDetailSeasonIndex(detailFocusedSeasonIndex);
            setDetailEpisodeIndex(0);
          }
          return;
        }

        if (focusZone === 'detail-episodes') {
          if (action === 'left') {
            setFocusZone('rail');
          } else if (action === 'up') {
            if (detailEpisodeIndex === 0) {
              enterZone(seasons.length > 1 ? 'detail-seasons' : 'detail-actions');
            } else {
              setDetailEpisodeIndex((i) => i - 1);
            }
          } else if (action === 'down') {
            setDetailEpisodeIndex((i) => clampIndex(i + 1, episodes.length));
          } else if (action === 'select') {
            const ep = episodes[detailEpisodeIndex];
            if (ep) void startPlayback(ep.id);
          }
          return;
        }
      }

      // 7. Home View
      if (activeSection === 'home') {
        if (focusZone === 'hero') {
          if (action === 'left') {
            if (heroButtonIndex === 0) setFocusZone('rail');
            else setHeroButtonIndex(0);
          } else if (action === 'right') {
            setHeroButtonIndex(1);
          } else if (action === 'down' && shelves.length > 0) {
            const saved = focusMemory.restore(`shelf-${shelves[0].id}`, { row: 0, col: 0 });
            setShelfRow(0);
            setShelfCol(clampIndex(saved.col, shelves[0].items.length));
            enterZone('shelves');
          } else if (action === 'select') {
            if (heroButtonIndex === 0) handleHeroPrimary();
            else handleHeroSecondary();
          } else if (action === 'back') {
            setFocusZone('rail');
          }
          return;
        }

        if (focusZone === 'shelves' && shelves.length > 0) {
          const currentShelf = shelves[shelfRow];
          const items = currentShelf?.items ?? [];
          if (action === 'left') {
            if (shelfCol === 0) {
              setFocusZone('rail');
            } else {
              const nextCol = shelfCol - 1;
              setShelfCol(nextCol);
              focusMemory.save(`shelf-${currentShelf.id}`, { row: shelfRow, col: nextCol });
            }
          } else if (action === 'right') {
            const nextCol = clampIndex(shelfCol + 1, items.length);
            setShelfCol(nextCol);
            focusMemory.save(`shelf-${currentShelf.id}`, { row: shelfRow, col: nextCol });
          } else if (action === 'up') {
            if (shelfRow === 0) {
              enterZone('hero');
            } else {
              focusMemory.save(`shelf-${currentShelf.id}`, { row: shelfRow, col: shelfCol });
              const nextRow = shelfRow - 1;
              const targetShelf = shelves[nextRow];
              const saved = focusMemory.restore(`shelf-${targetShelf.id}`, {
                row: nextRow,
                col: shelfCol,
              });
              setShelfRow(nextRow);
              setShelfCol(clampIndex(saved.col, targetShelf.items.length));
            }
          } else if (action === 'down') {
            if (shelfRow < shelves.length - 1) {
              focusMemory.save(`shelf-${currentShelf.id}`, { row: shelfRow, col: shelfCol });
              const nextRow = shelfRow + 1;
              const targetShelf = shelves[nextRow];
              const saved = focusMemory.restore(`shelf-${targetShelf.id}`, {
                row: nextRow,
                col: shelfCol,
              });
              setShelfRow(nextRow);
              setShelfCol(clampIndex(saved.col, targetShelf.items.length));
            }
          } else if (action === 'select') {
            const item = items[shelfCol];
            if (item) handleSelectShelfItem(item);
          } else if (action === 'secondary') {
            const item = items[shelfCol];
            if (item) void handleToggleMyList(item.seriesSlug, item.series?.title ?? item.title);
          } else if (action === 'back') {
            setFocusZone('rail');
          }
          return;
        }
      }

      // 8. Browse Views ('series' and 'continue')
      if (activeSection === 'series' || activeSection === 'continue') {
        const count =
          activeSection === 'series' ? filteredSeries.length : continueEpisodes.length;

        if (focusZone === 'browse-filters' && activeSection === 'series') {
          if (action === 'left') {
            if (filterIndex === 0) setFocusZone('rail');
            else setFilterIndex((i) => i - 1);
          } else if (action === 'right') {
            setFilterIndex((i) => clampIndex(i + 1, BROWSE_CATEGORIES.length));
          } else if (action === 'down' && count > 0) {
            setBrowseGridIndex((i) => clampIndex(i, count));
            enterZone('browse-grid');
          } else if (action === 'select') {
            const cat = BROWSE_CATEGORIES[filterIndex];
            if (cat) {
              setSelectedCategory(cat.id);
              setBrowseGridIndex(0);
            }
          } else if (action === 'back') {
            handleSelectNavSection('home');
          }
          return;
        }

        if (focusZone === 'browse-grid') {
          if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
            if (count === 0) {
              if (action === 'left') setFocusZone('rail');
              if (action === 'up' && activeSection === 'series') enterZone('browse-filters');
              return;
            }
            const res = moveGridIndex(browseGridIndex, action, count, browseColumns);
            if (res.exited === 'left') {
              setFocusZone('rail');
            } else if (res.exited === 'top' && activeSection === 'series') {
              enterZone('browse-filters');
            } else {
              setBrowseGridIndex(res.index);
            }
          } else if (action === 'select') {
            if (activeSection === 'series') {
              const s = filteredSeries[browseGridIndex];
              if (s) void openSeriesDetail(s.slug);
            } else {
              const ep = continueEpisodes[browseGridIndex];
              if (ep) void startPlayback(ep.id);
            }
          } else if (action === 'secondary' && activeSection === 'series') {
            const s = filteredSeries[browseGridIndex];
            if (s) void handleToggleMyList(s.slug, s.title);
          } else if (action === 'back') {
            handleSelectNavSection('home');
          }
          return;
        }
      }

      // 9. My List View
      if (activeSection === 'mylist') {
        const count = myListSeries.length;
        if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
          if (count === 0) {
            if (action === 'left') setFocusZone('rail');
            return;
          }
          const res = moveGridIndex(myListGridIndex, action, count, myListColumns);
          if (res.exited === 'left') {
            setFocusZone('rail');
          } else {
            setMyListGridIndex(res.index);
          }
        } else if (action === 'select') {
          if (count === 0) {
            handleSelectNavSection('series');
          } else {
            const s = myListSeries[myListGridIndex];
            if (s) void openSeriesDetail(s.slug);
          }
        } else if (action === 'secondary' && count > 0) {
          const s = myListSeries[myListGridIndex];
          if (s) void handleToggleMyList(s.slug, s.title);
        } else if (action === 'back') {
          handleSelectNavSection('home');
        }
        return;
      }

      // 10. Search View
      if (activeSection === 'search') {
        const totalResults = searchResults.series.length + searchResults.episodes.length;
        if (focusZone === 'search-keyboard') {
          const rowKeys = KEYBOARD_ROWS[oskRow] ?? KEYBOARD_ROWS[0];
          if (action === 'left') {
            if (oskCol === 0) setFocusZone('rail');
            else setOskCol((c) => c - 1);
          } else if (action === 'right') {
            if (oskCol >= rowKeys.length - 1) {
              if (totalResults > 0) {
                setSearchResultIndex(0);
                enterZone('search-results');
              }
            } else {
              setOskCol((c) => c + 1);
            }
          } else if (action === 'up') {
            const nextRow = clampIndex(oskRow - 1, KEYBOARD_ROWS.length);
            setOskRow(nextRow);
            setOskCol((c) => mapOskVerticalCol(oskRow, nextRow, c));
          } else if (action === 'down') {
            const nextRow = clampIndex(oskRow + 1, KEYBOARD_ROWS.length);
            setOskRow(nextRow);
            setOskCol((c) => mapOskVerticalCol(oskRow, nextRow, c));
          } else if (action === 'select') {
            const key = rowKeys[oskCol];
            if (key) handleOskKeyPress(key);
          } else if (action === 'back') {
            if (searchQuery.length > 0) {
              setSearchQuery((q) => q.slice(0, -1));
            } else {
              handleSelectNavSection('home');
            }
          }
          return;
        }

        if (focusZone === 'search-results') {
          if (action === 'left' || action === 'back') {
            enterZone('search-keyboard');
          } else if (action === 'up') {
            setSearchResultIndex((i) => clampIndex(i - 1, totalResults));
          } else if (action === 'down') {
            setSearchResultIndex((i) => clampIndex(i + 1, totalResults));
          } else if (action === 'select' && totalResults > 0) {
            if (searchResultIndex < searchResults.series.length) {
              const s = searchResults.series[searchResultIndex];
              if (s) void openSeriesDetail(s.slug);
            } else {
              const ep = searchResults.episodes[searchResultIndex - searchResults.series.length];
              if (ep) void startPlayback(ep.id);
            }
          }
          return;
        }
      }
    },
    [
      activePlayback,
      activeSection,
      browseColumns,
      browseGridIndex,
      closeSeriesDetail,
      continueEpisodes,
      detailActionIndex,
      detailEpisodeIndex,
      detailFocusedSeasonIndex,
      detailSeasonIndex,
      enterZone,
      filterIndex,
      filteredSeries,
      focusMemory,
      focusZone,
      handleHeroPrimary,
      handleHeroSecondary,
      handleExitApp,
      handleLandingSignIn,
      handleOskKeyPress,
      handlePlaySeriesPrimary,
      handleSelectNavSection,
      handleSelectShelfItem,
      handleSettingsActivate,
      handleToggleMyList,
      heroButtonIndex,
      isSettingsOpen,
      isSignInOpen,
      isSignedOutGate,
      landingFocusIndex,
      lastContentZone,
      myListColumns,
      myListGridIndex,
      myListSeries,
      openSeriesDetail,
      oskCol,
      oskRow,
      railIndex,
      searchQuery.length,
      searchResultIndex,
      searchResults.episodes,
      searchResults.series,
      selectedSeries,
      settingsRowIndex,
      shelfCol,
      shelfRow,
      shelves,
      startPlayback,
    ]
  );

  useInputActions(handleInputAction, true);

  // Context-aware bottom controller hint bar
  const controllerHints = useMemo(() => {
    if (isSettingsOpen) {
      return [
        { glyph: glyphs.dpad, label: 'Navigate' },
        { glyph: glyphs.select, label: 'Toggle' },
        { glyph: glyphs.back, label: 'Close' },
      ];
    }
    if (isSignedOutGate) {
      return [
        { glyph: glyphs.dpad, label: 'Navigate' },
        { glyph: glyphs.select, label: 'Select' },
        { glyph: glyphs.menu, label: 'Settings' },
      ];
    }
    if (focusZone === 'rail') {
      return [
        { glyph: glyphs.select, label: 'Select' },
        { glyph: glyphs.dpad, label: 'Navigate' },
        { glyph: glyphs.back, label: 'Exit' },
      ];
    }
    if (selectedSeries) {
      return [
        { glyph: glyphs.select, label: 'Select' },
        { glyph: `${glyphs.tabPrev}/${glyphs.tabNext}`, label: 'Season' },
        { glyph: glyphs.back, label: 'Back' },
        { glyph: glyphs.menu, label: 'Settings' },
      ];
    }
    if (activeSection === 'search') {
      return [
        { glyph: glyphs.dpad, label: 'Keys / Results' },
        { glyph: glyphs.select, label: 'Type / Open' },
        { glyph: glyphs.back, label: 'Backspace' },
      ];
    }
    return [
      { glyph: glyphs.select, label: 'Select' },
      { glyph: glyphs.secondary, label: 'My List' },
      { glyph: glyphs.search, label: 'Search' },
      { glyph: glyphs.menu, label: 'Settings' },
    ];
  }, [activeSection, focusZone, glyphs, isSettingsOpen, isSignedOutGate, selectedSeries]);

  return (
    <div className="bp-shell">
      {!isSignedOutGate && (
        <NavRail
          activeSection={selectedSeries ? 'series' : activeSection}
          focusedIndex={railIndex}
          isFocused={focusZone === 'rail' && !isSettingsOpen && !activePlayback}
          session={session}
          onSelect={handleSelectNavSection}
          onFocusIndex={(idx) =>
            runOnPointerHover(() => {
              setRailIndex(idx);
              setFocusZone('rail');
            })
          }
        />
      )}

      <main
        className={`bp-main${isSignedOutGate ? ' bp-main--full' : ''}`}
        aria-busy={loading}
      >
        {loading ? (
          <div className="bp-loading" role="status">
            <div className="bp-loading-mark">DROPOUT</div>
            <p className="bp-loading-sub">Loading Big Picture...</p>
          </div>
        ) : isSignedOutGate ? (
          <SignedOutGate
            focusedIndex={landingFocusIndex}
            isSigningIn={isLandingSigningIn}
            errorMessage={landingAuthError}
            isLiveMode={session.mode === 'live'}
            glyphs={glyphs}
            onSignIn={() => void handleLandingSignIn()}
            onOpenSettings={() => {
              setSettingsRowIndex(1);
              setIsSettingsOpen(true);
            }}
            onExit={handleExitApp}
            onHoverIndex={(idx) => runOnPointerHover(() => setLandingFocusIndex(idx))}
          />
        ) : selectedSeries ? (
          <SeriesDetailView
            series={selectedSeries}
            isInMyList={myListSlugs.includes(selectedSeries.slug)}
            selectedSeasonIndex={detailSeasonIndex}
            activeZone={
              focusZone === 'detail-actions' ||
              focusZone === 'detail-seasons' ||
              focusZone === 'detail-episodes'
                ? focusZone
                : 'rail'
            }
            focusedActionIndex={detailActionIndex}
            focusedSeasonIndex={detailFocusedSeasonIndex}
            focusedEpisodeIndex={detailEpisodeIndex}
            glyphs={glyphs}
            onPlayPrimary={handlePlaySeriesPrimary}
            onToggleMyList={() =>
              void handleToggleMyList(selectedSeries.slug, selectedSeries.title)
            }
            onBack={closeSeriesDetail}
            onSelectSeason={(idx) => {
              setDetailSeasonIndex(idx);
              setDetailFocusedSeasonIndex(idx);
              setDetailEpisodeIndex(0);
            }}
            onPlayEpisode={(ep) => void startPlayback(ep.id)}
            onFocusAction={(idx) =>
              runOnPointerHover(() => {
                setDetailActionIndex(idx);
                enterZone('detail-actions');
              })
            }
            onFocusSeason={(idx) =>
              runOnPointerHover(() => {
                setDetailFocusedSeasonIndex(idx);
                enterZone('detail-seasons');
              })
            }
            onFocusEpisode={(idx) =>
              runOnPointerHover(() => {
                setDetailEpisodeIndex(idx);
                enterZone('detail-episodes');
              })
            }
          />
        ) : activeSection === 'home' ? (
          <HomeView
            shelves={shelves}
            featuredSeries={featuredSeries}
            activeZone={focusZone === 'hero' || focusZone === 'shelves' ? focusZone : 'rail'}
            heroButtonIndex={heroButtonIndex}
            activeShelfRow={shelfRow}
            activeShelfCol={shelfCol}
            myListSlugs={myListSlugs}
            onHeroPrimary={handleHeroPrimary}
            onHeroSecondary={handleHeroSecondary}
            onSelectItem={handleSelectShelfItem}
            onFocusHeroButton={(idx) =>
              runOnPointerHover(() => {
                setHeroButtonIndex(idx);
                enterZone('hero');
              })
            }
            onFocusShelfCell={(row, col) =>
              runOnPointerHover(() => {
                setShelfRow(row);
                setShelfCol(col);
                const shelf = shelves[row];
                if (shelf) {
                  focusMemory.save(`shelf-${shelf.id}`, { row, col });
                }
                enterZone('shelves');
              })
            }
          />
        ) : activeSection === 'series' || activeSection === 'continue' ? (
          <BrowseView
            mode={activeSection}
            allSeries={allSeries}
            continueEpisodes={continueEpisodes}
            selectedCategory={selectedCategory}
            activeZone={
              focusZone === 'browse-filters' || focusZone === 'browse-grid' ? focusZone : 'rail'
            }
            focusedFilterIndex={filterIndex}
            focusedGridIndex={browseGridIndex}
            columns={browseColumns}
            onSelectCategory={(cat, idx) => {
              setSelectedCategory(cat);
              setFilterIndex(idx);
              setBrowseGridIndex(0);
              enterZone('browse-filters');
            }}
            onSelectSeries={(s) => void openSeriesDetail(s.slug)}
            onSelectEpisode={(ep) => void startPlayback(ep.id)}
            onHoverFilter={(idx) =>
              runOnPointerHover(() => {
                setFilterIndex(idx);
                enterZone('browse-filters');
              })
            }
            onHoverGrid={(idx) =>
              runOnPointerHover(() => {
                setBrowseGridIndex(idx);
                enterZone('browse-grid');
              })
            }
          />
        ) : activeSection === 'mylist' ? (
          <MyListView
            seriesList={myListSeries}
            isFocused={focusZone === 'mylist-grid'}
            focusedIndex={myListGridIndex}
            columns={myListColumns}
            onSelectSeries={(s) => void openSeriesDetail(s.slug)}
            onBrowseAll={() => handleSelectNavSection('series')}
            onHoverIndex={(idx) =>
              runOnPointerHover(() => {
                setMyListGridIndex(idx);
                enterZone('mylist-grid');
              })
            }
          />
        ) : (
          <SearchView
            query={searchQuery}
            results={searchResults}
            activeZone={
              focusZone === 'search-keyboard' || focusZone === 'search-results'
                ? focusZone
                : 'rail'
            }
            keyRow={oskRow}
            keyCol={oskCol}
            resultIndex={searchResultIndex}
            glyphs={glyphs}
            onQueryChange={setSearchQuery}
            onKeyPress={handleOskKeyPress}
            onSelectSeries={(s) => void openSeriesDetail(s.slug)}
            onSelectEpisode={(ep) => void startPlayback(ep.id)}
            onHoverKey={(row, col) =>
              runOnPointerHover(() => {
                setOskRow(row);
                setOskCol(col);
                enterZone('search-keyboard');
              })
            }
            onHoverResult={(idx) =>
              runOnPointerHover(() => {
                setSearchResultIndex(idx);
                enterZone('search-results');
              })
            }
          />
        )}
      </main>

      {!activePlayback && <ControllerHints hints={controllerHints} />}

      {activePlayback && (
        <PlayerOverlay
          source={activePlayback}
          settings={settings}
          glyphs={glyphs}
          lastAction={playerAction}
          onUpdateSetting={updateSetting}
          onSaveProgress={handleSaveProgress}
          onPlayPrevious={(prevEp) => void startPlayback(prevEp.id)}
          onPlayNext={(nextEp) => void startPlayback(nextEp.id)}
          onClose={() => setActivePlayback(null)}
        />
      )}

      <SettingsDrawer
        isOpen={isSettingsOpen}
        focusedIndex={settingsRowIndex}
        settings={settings}
        resolvedDisplayScale={resolvedDisplayScale}
        session={session}
        glyphs={glyphs}
        providerLabel={provider.label}
        onUpdateSetting={updateSetting}
        onOpenSignIn={() => {
          setIsSettingsOpen(false);
          void handleLandingSignIn();
        }}
        onSignOut={() => void handleSignOut()}
        onReload={() => {
          if (window.dropoutBridge?.app.reload) window.dropoutBridge.app.reload();
          else if (window.dropoutShell?.reload) window.dropoutShell.reload();
          else window.location.reload();
        }}
        onClose={() => setIsSettingsOpen(false)}
        onHoverIndex={(idx) => runOnPointerHover(() => setSettingsRowIndex(idx))}
      />

      <SignInModal
        isOpen={isSignInOpen}
        session={session}
        glyphs={glyphs}
        onSubmitEmail={async (email) => {
          const result = await provider.requestMagicLinkSignIn(email);
          if (result.ok) {
            setLoading(true);
            await refreshCatalog();
            setActiveSection('home');
            setRailIndex(1);
            setFocusZone('shelves');
            setLastContentZone('shelves');
            setIsSignInOpen(false);
            showToast(result.message || (email ? `Signed in as ${email}` : 'Signed in to Dropout'));
          }
          return result;
        }}
        onClose={() => setIsSignInOpen(false)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: '28px',
            right: '36px',
            zIndex: 90,
            background: 'rgba(20, 20, 28, 0.96)',
            color: 'var(--text-primary)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            borderRadius: 'var(--radius-squircle-md, 10px)',
            padding: '10px 18px',
            fontFamily: 'var(--font-body)',
            fontSize: '0.95rem',
            fontWeight: 600,
            boxShadow: '0 12px 32px rgba(0,0,0,0.6)',
            pointerEvents: 'none',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
