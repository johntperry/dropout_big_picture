import { Check, Play, Plus } from 'lucide-react';

export interface HeroBannerProps {
  title: string;
  eyebrow: string;
  subtitle: string;
  description: string;
  backdropUrl: string;
  accentColor?: string;
  primaryLabel: string;
  secondaryLabel: string;
  isInMyList?: boolean;
  isFocused: boolean;
  focusedButton: 0 | 1;
  onPrimary: () => void;
  onSecondary: () => void;
  onFocusButton?: (idx: 0 | 1) => void;
}

export function HeroBanner({
  title,
  eyebrow,
  subtitle,
  description,
  backdropUrl,
  primaryLabel,
  secondaryLabel,
  isInMyList = false,
  isFocused,
  focusedButton,
  onPrimary,
  onSecondary,
  onFocusButton,
}: HeroBannerProps) {
  const primaryFocused = isFocused && focusedButton === 0;
  const secondaryFocused = isFocused && focusedButton === 1;

  return (
    <section className="hero-banner" aria-label={title}>
      <div className="hero-banner__backdrop-layer" aria-hidden="true">
        {backdropUrl && (
          <img
            key={backdropUrl}
            src={backdropUrl}
            alt=""
            className="hero-banner__image"
            loading="eager"
          />
        )}
        <div className="hero-banner__vignette" />
      </div>

      <div className="hero-banner__content">
        {(eyebrow || subtitle) && (
          <div className="hero-banner__eyebrow-row">
            {eyebrow && <span className="hero-banner__eyebrow">{eyebrow}</span>}
            {eyebrow && subtitle && (
              <span className="hero-banner__sep" aria-hidden="true">
                ·
              </span>
            )}
            {subtitle && <span className="hero-banner__subtitle">{subtitle}</span>}
          </div>
        )}

        <h1 className="hero-banner__title">{title}</h1>

        {description && <p className="hero-banner__description">{description}</p>}

        <div className="hero-banner__actions">
          <button
            type="button"
            className={`bp-btn bp-btn--primary${primaryFocused ? ' is-focused' : ''}`}
            onClick={onPrimary}
            onMouseEnter={() => onFocusButton?.(0)}
          >
            <Play size={18} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
            <span>{primaryLabel}</span>
          </button>

          <button
            type="button"
            className={[
              'bp-btn',
              isInMyList ? 'bp-btn--active-list' : 'bp-btn--secondary',
              secondaryFocused ? ' is-focused' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={onSecondary}
            onMouseEnter={() => onFocusButton?.(1)}
          >
            {isInMyList ? (
              <Check size={18} strokeWidth={2.6} aria-hidden="true" />
            ) : (
              <Plus size={18} strokeWidth={2.6} aria-hidden="true" />
            )}
            <span>{secondaryLabel}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
