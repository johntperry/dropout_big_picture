import { useEffect, useRef } from 'react';
import { Clock, Film, Play, Search, Sparkles, Tv, X } from 'lucide-react';
import type { Episode, SearchResults, Series } from '@/types/catalog';
import type { GlyphLabels } from '@/types/navigation';
import { scrollElementIntoVerticalFrame } from '@/navigation';
import { OnScreenKeyboard } from '@/components/OnScreenKeyboard';

export interface SearchViewProps {
  query: string;
  results: SearchResults;
  activeZone: 'search-keyboard' | 'search-results' | 'rail';
  keyRow: number;
  keyCol: number;
  resultIndex: number;
  glyphs: GlyphLabels;
  onQueryChange: (q: string) => void;
  onKeyPress: (key: string) => void;
  onSelectSeries: (series: Series) => void;
  onSelectEpisode: (episode: Episode) => void;
  onHoverKey: (row: number, col: number) => void;
  onHoverResult: (idx: number) => void;
}

const QUICK_PICKS = ['Game Changer', 'Dimension 20', 'Make Some Noise', 'VIP'] as const;

function formatRuntime(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  }
  return `${mins}m`;
}

export function SearchView({
  query,
  results,
  activeZone,
  keyRow,
  keyCol,
  resultIndex,
  glyphs,
  onQueryChange,
  onKeyPress,
  onSelectSeries,
  onSelectEpisode,
  onHoverKey,
  onHoverResult,
}: SearchViewProps) {
  const viewRef = useRef<HTMLElement | null>(null);
  const resultsScrollRef = useRef<HTMLDivElement | null>(null);
  const seriesHeaderRef = useRef<HTMLDivElement | null>(null);
  const episodesHeaderRef = useRef<HTMLDivElement | null>(null);
  const resultRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasSteamKeyboard =
    typeof window !== 'undefined' &&
    Boolean(window.dropoutBridge?.app.openSteamKeyboard);

  const totalResults = results.series.length + results.episodes.length;

  useEffect(() => {
    resultsScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [query]);

  useEffect(() => {
    const resultsScroll = resultsScrollRef.current;
    const viewScroll = viewRef.current;
    const isIndependentScroll =
      Boolean(resultsScroll) &&
      (resultsScroll!.scrollHeight > resultsScroll!.clientHeight + 1 ||
        window.innerWidth > 1120);
    const container = isIndependentScroll ? resultsScroll : viewScroll;

    if (!container) {
      return;
    }

    if (activeZone === 'search-keyboard') {
      if (!isIndependentScroll && viewScroll && viewScroll.scrollTop > 0) {
        viewScroll.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (activeZone !== 'search-results' || totalResults === 0) {
      return;
    }

    const el = resultRefs.current[resultIndex];
    if (!el) {
      return;
    }

    const firstEl = resultRefs.current[0];
    const lastEl = resultRefs.current[totalResults - 1];
    const elRect = el.getBoundingClientRect();
    const elCenterY = (elRect.top + elRect.bottom) / 2;

    const isTopRow =
      resultIndex === 0 ||
      (Boolean(firstEl) &&
        Math.abs(
          elCenterY -
            (firstEl!.getBoundingClientRect().top +
              firstEl!.getBoundingClientRect().bottom) /
              2
        ) < 16);

    const isBottomRow =
      resultIndex >= totalResults - 1 ||
      (Boolean(lastEl) &&
        Math.abs(
          elCenterY -
            (lastEl!.getBoundingClientRect().top +
              lastEl!.getBoundingClientRect().bottom) /
              2
        ) < 16);

    const isFirstEpisodeAfterSeries =
      results.series.length > 0 && resultIndex === results.series.length;

    const contextEl = isFirstEpisodeAfterSeries
      ? episodesHeaderRef.current
      : isTopRow && !isIndependentScroll
        ? (seriesHeaderRef.current ?? episodesHeaderRef.current)
        : null;

    scrollElementIntoVerticalFrame(container, el, {
      contextEl,
      startMargin: 32,
      includeHintClearance: true,
      snapToStart: isTopRow && isIndependentScroll,
      snapToEnd: isBottomRow,
    });
  }, [activeZone, resultIndex, totalResults, results.series.length, results.episodes.length]);

  const handleOpenSteamKeyboard = async () => {
    const fn = window.dropoutBridge?.app.openSteamKeyboard;
    if (!fn) return;
    const nextText = await fn(query);
    if (typeof nextText === 'string') {
      onQueryChange(nextText);
    }
  };

  return (
    <section
      ref={viewRef}
      className="view-search"
      aria-label="Search Dropout catalog"
    >
      {/* Left Column: Query Display + Chips + On-Screen Keyboard */}
      <div className="search-left-pane">
        <header className="search-header">
          <div className="search-title-row">
            <Search size={24} className="search-title-icon" aria-hidden="true" />
            <h1 className="search-title">Search</h1>
          </div>
          <p className="search-hint-bar">
            <span>
              <kbd className="tv-glyph">{glyphs.dpad}</kbd> Navigate
            </span>
            <span>
              <kbd className="tv-glyph">{glyphs.select}</kbd> Type / Open
            </span>
            <span>
              <kbd className="tv-glyph">{glyphs.back}</kbd> Clear / Back
            </span>
          </p>
        </header>

        {/* Visual TV Search Bar + Physical Keyboard Direct Input Fallback */}
        <div
          className={`search-display-box ${
            activeZone === 'search-keyboard' ? 'is-active' : ''
          }`}
        >
          <Search size={20} className="search-display-icon" aria-hidden="true" />
          <div className="search-input-stack">
            <div className="search-visual-readout" aria-hidden="true">
              {query ? (
                <span className="search-visual-text">{query}</span>
              ) : (
                <span className="search-visual-placeholder">
                  Shows, campaigns, episodes, cast…
                </span>
              )}
              {activeZone === 'search-keyboard' ? (
                <span className="search-caret" />
              ) : null}
            </div>
            <input
              type="text"
              className="search-direct-input"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Shows, campaigns, episodes, cast…"
              aria-label="Search Dropout shows and episodes"
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          {query ? (
            <button
              type="button"
              className="search-clear-icon-btn"
              onClick={() => onQueryChange('')}
              aria-label="Clear search query"
            >
              <X size={18} />
            </button>
          ) : null}
        </div>

        {/* Quick-Pick Suggestion Chips */}
        <div className="search-quick-picks" aria-label="Popular searches">
          <span className="search-quick-label">
            <Sparkles size={14} aria-hidden="true" />
            <span>Quick Picks</span>
          </span>
          <div className="search-chips-row">
            {QUICK_PICKS.map((chip) => {
              const isSelected = query.trim().toLowerCase() === chip.toLowerCase();
              return (
                <button
                  key={chip}
                  type="button"
                  className={`search-chip ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => onQueryChange(chip)}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </div>

        {/* 10-Foot On-Screen Keyboard */}
        <OnScreenKeyboard
          isFocused={activeZone === 'search-keyboard'}
          focusedRow={keyRow}
          focusedCol={keyCol}
          hasSteamKeyboard={hasSteamKeyboard}
          onKeyPress={onKeyPress}
          onOpenSteamKeyboard={handleOpenSteamKeyboard}
          onHoverKey={onHoverKey}
        />
      </div>

      {/* Right Column: Live Filtered Series & Episodes */}
      <div className="search-right-pane">
        <div className="search-results-topbar">
          <h2 className="search-results-heading">
            {query.trim() ? `Results for “${query.trim()}”` : 'Popular on Dropout'}
          </h2>
          <span className="search-results-count">
            {totalResults} {totalResults === 1 ? 'match' : 'matches'}
          </span>
        </div>

        {totalResults === 0 ? (
          <div className="search-empty-state">
            <Film size={44} className="search-empty-icon" aria-hidden="true" />
            <h3 className="search-empty-title">No matches found</h3>
            <p className="search-empty-desc">
              We couldn&apos;t find anything matching &ldquo;{query}&rdquo;. Try another
              title, cast member, or choose a quick pick on the left.
            </p>
          </div>
        ) : (
          <div className="search-results-scroll" ref={resultsScrollRef}>
            {/* Series Section */}
            {results.series.length > 0 ? (
              <div className="search-results-group">
                <div className="search-group-header" ref={seriesHeaderRef}>
                  <Tv size={15} aria-hidden="true" />
                  <span>Series ({results.series.length})</span>
                </div>

                <div className="search-series-grid">
                  {results.series.map((series, idx) => {
                    const flatIdx = idx;
                    const isFocused =
                      activeZone === 'search-results' && resultIndex === flatIdx;
                    return (
                      <button
                        key={series.slug}
                        ref={(el) => {
                          resultRefs.current[flatIdx] = el;
                        }}
                        type="button"
                        className={`search-series-card ${isFocused ? 'is-focused' : ''}`}
                        data-focused={isFocused}
                        onClick={() => {
                          onHoverResult(flatIdx);
                          onSelectSeries(series);
                        }}
                        onMouseEnter={() => onHoverResult(flatIdx)}
                      >
                        <div className="search-series-thumb-wrap">
                          <img
                            src={series.backdropUrl}
                            alt={series.title}
                            className="search-series-thumb"
                            loading="lazy"
                          />
                          {series.badge ? (
                            <span className="search-card-badge">{series.badge}</span>
                          ) : null}
                        </div>
                        <div className="search-series-body">
                          <div className="search-card-meta">
                            <span>{series.categoryLabel}</span>
                            <span>·</span>
                            <span>
                              {series.seasonCount}{' '}
                              {series.seasonCount === 1 ? 'Season' : 'Seasons'}
                            </span>
                          </div>
                          <h3 className="search-card-title">{series.title}</h3>
                          <p className="search-card-subtitle">{series.tagline}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Episodes Section */}
            {results.episodes.length > 0 ? (
              <div className="search-results-group">
                <div className="search-group-header" ref={episodesHeaderRef}>
                  <Play size={15} aria-hidden="true" />
                  <span>Episodes ({results.episodes.length})</span>
                </div>

                <div className="search-episodes-list">
                  {results.episodes.map((episode, epIdx) => {
                    const flatIdx = results.series.length + epIdx;
                    const isFocused =
                      activeZone === 'search-results' && resultIndex === flatIdx;
                    const progress =
                      episode.durationSeconds > 0 && episode.watchedSeconds > 0
                        ? Math.min(
                            100,
                            (episode.watchedSeconds / episode.durationSeconds) * 100
                          )
                        : 0;

                    return (
                      <button
                        key={episode.id}
                        ref={(el) => {
                          resultRefs.current[flatIdx] = el;
                        }}
                        type="button"
                        className={`search-episode-card ${isFocused ? 'is-focused' : ''}`}
                        data-focused={isFocused}
                        onClick={() => {
                          onHoverResult(flatIdx);
                          onSelectEpisode(episode);
                        }}
                        onMouseEnter={() => onHoverResult(flatIdx)}
                      >
                        <div className="search-episode-thumb-wrap">
                          <img
                            src={episode.thumbnailUrl}
                            alt={episode.title}
                            className="search-episode-thumb"
                            loading="lazy"
                          />
                          <span className="search-episode-duration">
                            {formatRuntime(episode.durationSeconds)}
                          </span>
                          {progress > 0 ? (
                            <div className="search-episode-progress-track">
                              <div
                                className="search-episode-progress-fill"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          ) : null}
                        </div>
                        <div className="search-episode-body">
                          <div className="search-card-meta">
                            <span className="search-episode-code">
                              S{episode.seasonNumber}E{episode.episodeNumber}
                            </span>
                            <span>{episode.seriesTitle}</span>
                            <span>·</span>
                            <span className="search-episode-time-meta">
                              <Clock size={12} aria-hidden="true" />
                              {formatRuntime(episode.durationSeconds)}
                            </span>
                          </div>
                          <h3 className="search-card-title">{episode.title}</h3>
                          <p className="search-card-subtitle">{episode.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
