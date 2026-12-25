import { useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import { Bookmark, Compass } from 'lucide-react';
import type { Series, ShelfItem } from '@/types/catalog';
import { MediaCard } from '@/components/MediaCard';

export interface MyListViewProps {
  seriesList: Series[];
  isFocused: boolean;
  focusedIndex: number;
  columns: number;
  onSelectSeries: (series: Series) => void;
  onBrowseAll: () => void;
  onHoverIndex: (idx: number) => void;
}

function seriesToShelfItem(series: Series): ShelfItem {
  const seasonLabel =
    series.seasonCount === 1 ? '1 Season' : `${series.seasonCount} Seasons`;
  return {
    id: `mylist-${series.slug}`,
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

export function MyListView({
  seriesList,
  isFocused,
  focusedIndex,
  columns,
  onSelectSeries,
  onBrowseAll,
  onHoverIndex,
}: MyListViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const cards = useMemo(() => seriesList.map(seriesToShelfItem), [seriesList]);

  useEffect(() => {
    if (!isFocused || seriesList.length === 0) {
      return;
    }

    const container = scrollContainerRef.current;
    const grid = gridRef.current;
    if (!container || !grid) {
      return;
    }

    const cardEl = grid.children.item(focusedIndex) as HTMLElement | null;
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
  }, [isFocused, focusedIndex, seriesList.length]);

  const gridStyle = {
    '--grid-cols': Math.max(1, columns),
  } as CSSProperties;

  return (
    <section className="mylist-view" aria-label="My List">
      <header className="view-header">
        <h1 className="view-header__title">My List</h1>
      </header>

      {seriesList.length === 0 ? (
        <div className="bp-empty-state">
          <div className="bp-empty-state__icon" aria-hidden="true">
            <Bookmark size={32} strokeWidth={2.2} />
          </div>
          <h2 className="bp-empty-state__title">Your Dropout watchlist is empty</h2>
          <p className="bp-empty-state__copy">
            Save your favorite campaigns, game shows, and improv specials from Home or
            any series page so they are one click away on the couch.
          </p>
          <div className="bp-empty-state__cta">
            <button
              type="button"
              className={`bp-btn bp-btn--primary${isFocused ? ' is-focused' : ''}`}
              onClick={onBrowseAll}
            >
              <Compass size={18} strokeWidth={2.4} aria-hidden="true" />
              <span>Browse All Series</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bp-grid-scroll" ref={scrollContainerRef}>
          <div className="bp-grid" ref={gridRef} style={gridStyle}>
            {cards.map((item, idx) => (
              <MediaCard
                key={item.id}
                item={item}
                aspect="poster"
                focused={isFocused && focusedIndex === idx}
                onSelect={() => {
                  const target = seriesList[idx];
                  if (target) onSelectSeries(target);
                }}
                onHover={() => onHoverIndex(idx)}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
