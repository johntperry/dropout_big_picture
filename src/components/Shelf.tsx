import { useLayoutEffect, useRef, useState } from 'react';
import type { Shelf as ShelfData, ShelfItem } from '@/types/catalog';
import { computeShelfTranslateX } from '@/navigation';
import { MediaCard } from './MediaCard';

export interface ShelfProps {
  shelf: ShelfData;
  isActiveRow: boolean;
  focusedCol: number;
  onSelectItem: (item: ShelfItem) => void;
  onHoverItem?: (col: number) => void;
}

export function Shelf({
  shelf,
  isActiveRow,
  focusedCol,
  onSelectItem,
  onHoverItem,
}: ShelfProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [translateX, setTranslateX] = useState(0);

  const clampedCol =
    shelf.items.length > 0
      ? Math.max(0, Math.min(focusedCol, shelf.items.length - 1))
      : 0;

  useLayoutEffect(() => {
    if (!isActiveRow) {
      return;
    }

    const computeOffset = () => {
      const viewport = viewportRef.current;
      const track = trackRef.current;
      if (!viewport || !track) {
        return;
      }

      const cardEl = track.children.item(clampedCol) as HTMLElement | null;
      if (!cardEl) {
        setTranslateX(0);
        return;
      }

      const viewportStyle = window.getComputedStyle(viewport);
      const padLeft = parseFloat(viewportStyle.paddingLeft) || 0;
      const padRight = parseFloat(viewportStyle.paddingRight) || 0;
      const visibleWidth = viewport.clientWidth - padLeft - padRight;

      setTranslateX(
        computeShelfTranslateX({
          focusedCol: clampedCol,
          itemCount: shelf.items.length,
          cardLeft: cardEl.offsetLeft,
          cardWidth: cardEl.offsetWidth,
          visibleWidth,
          trackWidth: track.scrollWidth,
          leadIn: 36,
        })
      );
    };

    computeOffset();
    window.addEventListener('resize', computeOffset);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(computeOffset);
      if (viewportRef.current) ro.observe(viewportRef.current);
      if (trackRef.current) ro.observe(trackRef.current);
    }

    return () => {
      window.removeEventListener('resize', computeOffset);
      ro?.disconnect();
    };
  }, [isActiveRow, clampedCol, shelf.items.length, shelf.id]);

  if (shelf.items.length === 0) {
    return null;
  }

  return (
    <section
      className={`shelf${isActiveRow ? ' shelf--active' : ''}`}
      aria-label={shelf.title}
    >
      <header className="shelf__header">
        <h2 className="shelf__title">{shelf.title}</h2>
      </header>

      <div className="shelf__viewport" ref={viewportRef}>
        <div
          className="shelf__track"
          ref={trackRef}
          style={{ transform: `translate3d(-${translateX}px, 0, 0)` }}
        >
          {shelf.items.map((item, colIdx) => (
            <MediaCard
              key={item.id}
              item={item}
              aspect={shelf.cardAspect}
              focused={isActiveRow && clampedCol === colIdx}
              onSelect={() => onSelectItem(item)}
              onHover={onHoverItem ? () => onHoverItem(colIdx) : undefined}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
