import { useLayoutEffect, useRef, useState } from 'react';
import type { Series, Shelf as ShelfData, ShelfItem } from '@/types/catalog';
import { HeroBanner } from '@/components/HeroBanner';
import { Shelf } from '@/components/Shelf';

export interface HomeViewProps {
  shelves: ShelfData[];
  featuredSeries: Series | null;
  activeZone: 'hero' | 'shelves' | 'rail';
  heroButtonIndex: 0 | 1;
  activeShelfRow: number;
  activeShelfCol: number;
  myListSlugs: string[];
  onHeroPrimary: () => void;
  onHeroSecondary: () => void;
  onSelectItem: (item: ShelfItem) => void;
  onFocusHeroButton: (idx: 0 | 1) => void;
  onFocusShelfCell: (row: number, col: number) => void;
}

function getHeroData(
  activeZone: 'hero' | 'shelves' | 'rail',
  focusedItem: ShelfItem | null,
  featuredSeries: Series | null,
  myListSlugs: string[],
) {
  if (activeZone === 'shelves' && focusedItem) {
    const isEpisode = focusedItem.type === 'episode';
    const hasProgress =
      typeof focusedItem.progressPercent === 'number' &&
      focusedItem.progressPercent > 0;
    const inMyList = myListSlugs.includes(focusedItem.seriesSlug);

    const eyebrow =
      focusedItem.badge ||
      (isEpisode
        ? focusedItem.episode?.seriesTitle ?? 'Episode'
        : focusedItem.series?.categoryLabel ?? 'Featured Series');

    const includeRemaining =
      Boolean(focusedItem.remainingLabel) &&
      !focusedItem.meta?.includes(focusedItem.remainingLabel!) &&
      !focusedItem.subtitle?.includes(focusedItem.remainingLabel!);

    const subtitleParts = [
      focusedItem.subtitle,
      focusedItem.meta,
      includeRemaining ? focusedItem.remainingLabel : undefined,
    ].filter(Boolean);

    const description =
      focusedItem.episode?.description ??
      focusedItem.series?.description ??
      focusedItem.series?.tagline ??
      '';

    return {
      title: focusedItem.title,
      eyebrow,
      subtitle: subtitleParts.join(' · '),
      description,
      backdropUrl: focusedItem.backdropUrl || focusedItem.imageUrl,
      accentColor: focusedItem.accentColor,
      primaryLabel: isEpisode
        ? hasProgress
          ? 'Resume Episode'
          : 'Play Episode'
        : 'Watch Series',
      secondaryLabel: inMyList ? 'In My List' : 'My List',
      isInMyList: inMyList,
    };
  }

  if (featuredSeries) {
    const inMyList = myListSlugs.includes(featuredSeries.slug);
    const seasonWord = featuredSeries.seasonCount === 1 ? 'Season' : 'Seasons';
    return {
      title: featuredSeries.title,
      eyebrow: featuredSeries.badge || `Featured · ${featuredSeries.categoryLabel}`,
      subtitle: `${featuredSeries.categoryLabel} · ${featuredSeries.yearRange} · ${featuredSeries.seasonCount} ${seasonWord}`,
      description: featuredSeries.description || featuredSeries.tagline,
      backdropUrl: featuredSeries.backdropUrl,
      accentColor: featuredSeries.accentColor,
      primaryLabel: 'Watch Now',
      secondaryLabel: inMyList ? 'In My List' : 'My List',
      isInMyList: inMyList,
    };
  }

  return {
    title: 'Dropout Big Picture',
    eyebrow: 'Dropout.tv',
    subtitle: 'Independent comedy, actual play, and original game shows',
    description:
      'Built for living-room televisions and Steam Deck Big Picture mode.',
    backdropUrl: '',
    accentColor: '#FEEA3B',
    primaryLabel: 'Explore Shows',
    secondaryLabel: 'My List',
    isInMyList: false,
  };
}

export function HomeView({
  shelves,
  featuredSeries,
  activeZone,
  heroButtonIndex,
  activeShelfRow,
  activeShelfCol,
  myListSlugs,
  onHeroPrimary,
  onHeroSecondary,
  onSelectItem,
  onFocusHeroButton,
  onFocusShelfCell,
}: HomeViewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [translateY, setTranslateY] = useState(0);

  const visibleShelves = shelves.filter((s) => s.items.length > 0);
  const activeShelf = visibleShelves[activeShelfRow] ?? null;
  const focusedItem =
    activeShelf && activeShelf.items.length > 0
      ? activeShelf.items[
          Math.max(0, Math.min(activeShelfCol, activeShelf.items.length - 1))
        ] ?? null
      : null;

  const heroData = getHeroData(
    activeZone,
    focusedItem,
    featuredSeries,
    myListSlugs,
  );

  useLayoutEffect(() => {
    const computeVerticalOffset = () => {
      const viewport = viewportRef.current;
      const track = trackRef.current;
      if (!viewport || !track) {
        return;
      }

      if (activeZone === 'hero') {
        setTranslateY(0);
        return;
      }

      const rowEl = track.children.item(activeShelfRow) as HTMLElement | null;
      if (!rowEl) {
        setTranslateY(0);
        return;
      }

      const viewportHeight = viewport.clientHeight;
      const maxScroll = Math.max(0, track.scrollHeight - viewportHeight);
      const topPadding = 8;

      const rootStyle = window.getComputedStyle(document.documentElement);
      const hintClearance =
        parseFloat(rootStyle.getPropertyValue('--hint-bar-clearance')) || 64;
      const bottomReserve = Math.min(Math.round(hintClearance * 0.72), 62);
      const safeBottom = Math.max(200, viewportHeight - bottomReserve);

      const rowTop = rowEl.offsetTop;
      const rowHeight = rowEl.offsetHeight;
      const rowBottom = rowTop + rowHeight;

      let desired = activeShelfRow === 0 ? 0 : Math.max(0, rowTop - topPadding);

      // Keep the active shelf's bottom (cards, titles, focus ring) cleanly unclipped
      if (rowBottom - desired > safeBottom) {
        if (rowHeight <= safeBottom) {
          desired = Math.max(0, rowBottom - safeBottom);
        } else {
          desired = Math.max(0, rowTop - topPadding);
        }
      }

      // Never scroll past the active shelf's own top heading (e.g. "Featured")
      const maxTopForRow = Math.max(0, rowTop - topPadding);
      if (desired > maxTopForRow) {
        desired = maxTopForRow;
      }

      setTranslateY(Math.max(0, Math.min(desired, maxScroll)));
    };

    computeVerticalOffset();
    window.addEventListener('resize', computeVerticalOffset);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(computeVerticalOffset);
      if (viewportRef.current) ro.observe(viewportRef.current);
      if (trackRef.current) ro.observe(trackRef.current);
    }

    return () => {
      window.removeEventListener('resize', computeVerticalOffset);
      ro?.disconnect();
    };
  }, [activeZone, activeShelfRow, visibleShelves.length]);

  return (
    <div className="home-view">
      <HeroBanner
        title={heroData.title}
        eyebrow={heroData.eyebrow}
        subtitle={heroData.subtitle}
        description={heroData.description}
        backdropUrl={heroData.backdropUrl}
        accentColor={heroData.accentColor}
        primaryLabel={heroData.primaryLabel}
        secondaryLabel={heroData.secondaryLabel}
        isInMyList={heroData.isInMyList}
        isFocused={activeZone === 'hero'}
        focusedButton={heroButtonIndex}
        onPrimary={onHeroPrimary}
        onSecondary={onHeroSecondary}
        onFocusButton={onFocusHeroButton}
      />

      <div className="home-view__shelves-viewport" ref={viewportRef}>
        <div
          className="home-view__shelves-track"
          ref={trackRef}
          style={{ transform: `translate3d(0, -${translateY}px, 0)` }}
        >
          {visibleShelves.map((shelf, rowIdx) => (
            <Shelf
              key={shelf.id}
              shelf={shelf}
              isActiveRow={activeZone === 'shelves' && activeShelfRow === rowIdx}
              focusedCol={activeShelfRow === rowIdx ? activeShelfCol : 0}
              onSelectItem={onSelectItem}
              onHoverItem={(colIdx) => onFocusShelfCell(rowIdx, colIdx)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
