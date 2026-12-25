import { useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import { PlayCircle, Tv } from 'lucide-react';
import type { Episode, Series, ShelfItem } from '@/types/catalog';
import { MediaCard } from '@/components/MediaCard';

export const BROWSE_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Shows' },
  { id: 'game-show', label: 'Game Shows' },
  { id: 'improv', label: 'Improv' },
  { id: 'actual-play', label: 'Actual Play' },
  { id: 'talk-show', label: 'Talk Shows' },
  { id: 'cooking', label: 'Cooking' },
  { id: 'comedy', label: 'Comedy' },
];

export interface BrowseViewProps {
  mode: 'series' | 'continue';
  allSeries: Series[];
  continueEpisodes: Episode[];
  selectedCategory: string;
  activeZone: 'browse-filters' | 'browse-grid' | 'rail';
  focusedFilterIndex: number;
  focusedGridIndex: number;
  columns: number;
  onSelectCategory: (cat: string, idx: number) => void;
  onSelectSeries: (series: Series) => void;
  onSelectEpisode: (episode: Episode) => void;
  onHoverFilter: (idx: number) => void;
  onHoverGrid: (idx: number) => void;
}

function formatRemaining(durationSeconds: number, watchedSeconds: number): string {
  const remainingSec = Math.max(0, durationSeconds - watchedSeconds);
  const mins = Math.max(1, Math.ceil(remainingSec / 60));
  return `${mins}m left`;
}

function formatRuntime(durationSeconds: number): string {
  const mins = Math.max(1, Math.round(durationSeconds / 60));
  return `${mins}m`;
}

function seriesToShelfItem(series: Series): ShelfItem {
  const seasonLabel = series.seasonCount === 1 ? '1 Season' : `${series.seasonCount} Seasons`;
  return {
    id: `series-${series.slug}`,
    type: 'series',
    seriesSlug: series.slug,
    title: series.title,
    subtitle: series.categoryLabel,
    meta: `${seasonLabel} · ${series.yearRange}`,
    imageUrl: series.posterUrl,
    backdropUrl: series.backdropUrl,
    accentColor: series.accentColor,
    badge: series.badge,
    series,
  };
}

function episodeToShelfItem(episode: Episode): ShelfItem {
  const progressPercent =
    episode.durationSeconds > 0
      ? Math.min(100, Math.round((episode.watchedSeconds / episode.durationSeconds) * 100))
      : 0;

  return {
    id: `episode-${episode.id}`,
    type: 'episode',
    seriesSlug: episode.seriesSlug,
    title: episode.title,
    subtitle: `${episode.seriesTitle} · S${episode.seasonNumber}E${episode.episodeNumber}`,
    meta: formatRuntime(episode.durationSeconds),
    imageUrl: episode.thumbnailUrl,
    backdropUrl: episode.thumbnailUrl,
    accentColor: '#FEEA3B',
    badge: episode.isNew ? 'NEW' : undefined,
    progressPercent,
    remainingLabel: formatRemaining(episode.durationSeconds, episode.watchedSeconds),
    episode,
  };
}

export function BrowseView({
  mode,
  allSeries,
  continueEpisodes,
  selectedCategory,
  activeZone,
  focusedFilterIndex,
  focusedGridIndex,
  columns,
  onSelectCategory,
  onSelectSeries,
  onSelectEpisode,
  onHoverFilter,
  onHoverGrid,
}: BrowseViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const filterBarRef = useRef<HTMLDivElement>(null);

  const filteredSeries = useMemo(() => {
    if (selectedCategory === 'all') {
      return allSeries;
    }
    return allSeries.filter((s) => s.category === selectedCategory);
  }, [allSeries, selectedCategory]);

  const seriesCards = useMemo(
    () => filteredSeries.map(seriesToShelfItem),
    [filteredSeries],
  );

  const episodeCards = useMemo(
    () => continueEpisodes.map(episodeToShelfItem),
    [continueEpisodes],
  );

  const itemCount = mode === 'series' ? seriesCards.length : episodeCards.length;

  useEffect(() => {
    if (activeZone !== 'browse-filters') {
      return;
    }
    const bar = filterBarRef.current;
    const pill = bar?.children.item(focusedFilterIndex) as HTMLElement | null;
    pill?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [activeZone, focusedFilterIndex]);

  useEffect(() => {
    if (activeZone !== 'browse-grid') {
      return;
    }
    const container = scrollContainerRef.current;
    const grid = gridRef.current;
    if (!container || !grid) {
      return;
    }
    const cardEl = grid.children.item(focusedGridIndex) as HTMLElement | null;
    if (!cardEl) {
      return;
    }

    const margin = 36;
    const cardTop = cardEl.offsetTop;
    const cardBottom = cardTop + cardEl.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;

    if (cardTop - margin < viewTop) {
      container.scrollTo({ top: Math.max(0, cardTop - margin), behavior: 'smooth' });
    } else if (cardBottom + margin > viewBottom) {
      container.scrollTo({
        top: Math.max(0, cardBottom + margin - container.clientHeight),
        behavior: 'smooth',
      });
    }
  }, [activeZone, focusedGridIndex, mode, selectedCategory]);

  const gridStyle = {
    '--grid-cols': Math.max(1, columns),
  } as CSSProperties;

  return (
    <section
      className="browse-view"
      aria-label={mode === 'series' ? 'Browse Series' : 'Continue Watching'}
    >
      <header className="view-header">
        <h1 className="view-header__title">
          {mode === 'series' ? 'All Series' : 'Continue Watching'}
        </h1>
      </header>

      {mode === 'series' && (
        <div
          className="browse-filters"
          ref={filterBarRef}
          role="tablist"
          aria-label="Series categories"
        >
          {BROWSE_CATEGORIES.map((category, idx) => {
            const isSelected = selectedCategory === category.id;
            const isFocused =
              activeZone === 'browse-filters' && focusedFilterIndex === idx;
            const classes = [
              'filter-pill',
              isSelected ? 'filter-pill--active' : '',
              isFocused ? 'filter-pill--focused' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={classes}
                onClick={() => onSelectCategory(category.id, idx)}
                onMouseEnter={() => onHoverFilter(idx)}
              >
                {category.label}
              </button>
            );
          })}
        </div>
      )}

      {itemCount === 0 ? (
        <div className="bp-empty-state">
          <div className="bp-empty-state__icon" aria-hidden="true">
            {mode === 'series' ? (
              <Tv size={32} strokeWidth={2.2} />
            ) : (
              <PlayCircle size={32} strokeWidth={2.2} />
            )}
          </div>
          <h2 className="bp-empty-state__title">
            {mode === 'series'
              ? 'No series in this category yet'
              : 'Nothing in progress right now'}
          </h2>
          <p className="bp-empty-state__copy">
            {mode === 'series'
              ? 'Try another genre filter above to explore the full Dropout library.'
              : 'Start any episode of Game Changer, Dimension 20, or Make Some Noise and your progress will sync right here.'}
          </p>
        </div>
      ) : (
        <div className="bp-grid-scroll" ref={scrollContainerRef}>
          <div className="bp-grid" ref={gridRef} style={gridStyle}>
            {mode === 'series'
              ? seriesCards.map((item, idx) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    aspect="poster"
                    focused={activeZone === 'browse-grid' && focusedGridIndex === idx}
                    onSelect={() => {
                      const target = filteredSeries[idx];
                      if (target) onSelectSeries(target);
                    }}
                    onHover={() => onHoverGrid(idx)}
                  />
                ))
              : episodeCards.map((item, idx) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    aspect="landscape"
                    focused={activeZone === 'browse-grid' && focusedGridIndex === idx}
                    onSelect={() => {
                      const target = continueEpisodes[idx];
                      if (target) onSelectEpisode(target);
                    }}
                    onHover={() => onHoverGrid(idx)}
                  />
                ))}
          </div>
        </div>
      )}
    </section>
  );
}
