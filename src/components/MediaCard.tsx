import type { ShelfItem } from '@/types/catalog';

export interface MediaCardProps {
  item: ShelfItem;
  aspect: 'landscape' | 'poster';
  focused: boolean;
  onSelect: () => void;
  onHover?: () => void;
}

export function MediaCard({
  item,
  aspect,
  focused,
  onSelect,
  onHover,
}: MediaCardProps) {
  const clampedProgress =
    typeof item.progressPercent === 'number'
      ? Math.max(0, Math.min(100, item.progressPercent))
      : 0;

  const classes = [
    'media-card',
    aspect === 'poster' ? 'media-card--poster' : 'media-card--landscape',
    focused ? 'media-card--focused' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={classes}
      onClick={onSelect}
      onMouseEnter={onHover}
      aria-label={`${item.title}${item.subtitle ? ` — ${item.subtitle}` : ''}`}
    >
      <div className="media-card__art">
        <img
          src={item.imageUrl}
          alt={item.title}
          className="media-card__img"
          loading="lazy"
        />
        <div className="media-card__art-vignette" aria-hidden="true" />

        {item.badge && <span className="media-card__badge">{item.badge}</span>}

        {item.remainingLabel && (
          <span className="media-card__remaining">{item.remainingLabel}</span>
        )}

        {clampedProgress > 0 && (
          <div
            className="media-card__progress"
            role="progressbar"
            aria-valuenow={Math.round(clampedProgress)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="media-card__progress-fill"
              style={{ width: `${clampedProgress}%` }}
            />
          </div>
        )}
      </div>

      {aspect !== 'poster' && (
        <div className="media-card__body">
          <span className="media-card__title">{item.title}</span>
          {item.type !== 'series' && item.subtitle && (
            <span className="media-card__subtitle">{item.subtitle}</span>
          )}
          {item.meta && <span className="media-card__meta">{item.meta}</span>}
        </div>
      )}
    </button>
  );
}
