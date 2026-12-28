import { useEffect, useMemo, useRef } from 'react';
import {
  Check,
  Clock,
  Film,
  Play,
  Plus,
  RotateCcw,
  Users,
} from 'lucide-react';
import type { Episode, Series } from '@/types/catalog';
import type { GlyphLabels } from '@/types/navigation';
import {
  scrollElementIntoHorizontalFrame,
  scrollElementIntoVerticalFrame,
} from '@/navigation';

export interface SeriesDetailViewProps {
  series: Series;
  isInMyList: boolean;
  selectedSeasonIndex: number;
  activeZone: 'detail-actions' | 'detail-seasons' | 'detail-episodes' | 'rail';
  focusedActionIndex: number;
  focusedSeasonIndex: number;
  focusedEpisodeIndex: number;
  glyphs: GlyphLabels;
  onPlayPrimary: () => void;
  onToggleMyList: () => void;
  onBack: () => void;
  onSelectSeason: (idx: number) => void;
  onPlayEpisode: (episode: Episode) => void;
  onFocusAction: (idx: number) => void;
  onFocusSeason: (idx: number) => void;
  onFocusEpisode: (idx: number) => void;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${Math.max(1, mins)}m`;
}

function getProgressPercent(episode: Episode): number {
  if (episode.durationSeconds <= 0 || episode.watchedSeconds <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, (episode.watchedSeconds / episode.durationSeconds) * 100));
}

function getRemainingLabel(episode: Episode): string | null {
  if (episode.watchedSeconds <= 0 || episode.durationSeconds <= 0) {
    return null;
  }
  const remaining = episode.durationSeconds - episode.watchedSeconds;
  if (remaining <= 45) {
    return 'Watched';
  }
  return `${formatDuration(remaining)} left`;
}

export function SeriesDetailView({
  series,
  isInMyList,
  selectedSeasonIndex,
  activeZone,
  focusedActionIndex,
  focusedSeasonIndex,
  focusedEpisodeIndex,
  glyphs,
  onPlayPrimary,
  onToggleMyList,
  onBack,
  onSelectSeason,
  onPlayEpisode,
  onFocusAction,
  onFocusSeason,
  onFocusEpisode,
}: SeriesDetailViewProps) {
  const safeSeasonIndex = Math.min(
    Math.max(0, selectedSeasonIndex),
    Math.max(0, series.seasons.length - 1)
  );
  const activeSeason = series.seasons[safeSeasonIndex] ?? series.seasons[0];
  const episodes = activeSeason?.episodes ?? [];

  const viewRef = useRef<HTMLElement | null>(null);
  const seasonsHeaderRef = useRef<HTMLDivElement | null>(null);
  const seasonsStripRef = useRef<HTMLDivElement | null>(null);
  const episodesHeaderRef = useRef<HTMLDivElement | null>(null);
  const episodeRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const seasonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const primaryEpisodeInfo = useMemo(() => {
    let resumeEp: Episode | null = null;
    for (const season of series.seasons) {
      for (const ep of season.episodes) {
        if (ep.watchedSeconds > 30 && ep.watchedSeconds < ep.durationSeconds - 45) {
          resumeEp = ep;
        }
      }
    }
    if (resumeEp) {
      return {
        isResume: true,
        label: `Resume S${resumeEp.seasonNumber}E${resumeEp.episodeNumber}`,
        episode: resumeEp,
      };
    }
    const firstEp = series.seasons[0]?.episodes[0] ?? null;
    return {
      isResume: false,
      label: firstEp
        ? `Watch S${firstEp.seasonNumber}E${firstEp.episodeNumber}`
        : 'Watch Episode 1',
      episode: firstEp,
    };
  }, [series]);

  useEffect(() => {
    viewRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    seasonsStripRef.current?.scrollTo({ left: 0, behavior: 'auto' });
  }, [series.slug]);

  useEffect(() => {
    if (activeZone === 'detail-actions') {
      viewRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activeZone, focusedActionIndex]);

  useEffect(() => {
    if (activeZone === 'detail-episodes') {
      const el = episodeRefs.current[focusedEpisodeIndex];
      const isFirstEpisode = focusedEpisodeIndex <= 0;
      const isLastEpisode = focusedEpisodeIndex >= episodes.length - 1;
      scrollElementIntoVerticalFrame(viewRef.current, el, {
        contextEl: isFirstEpisode ? episodesHeaderRef.current : null,
        startMargin: 36,
        includeHintClearance: true,
        snapToEnd: isLastEpisode,
      });
    }
  }, [activeZone, focusedEpisodeIndex, safeSeasonIndex, episodes.length]);

  useEffect(() => {
    if (activeZone === 'detail-seasons') {
      const el = seasonRefs.current[focusedSeasonIndex];
      scrollElementIntoVerticalFrame(viewRef.current, seasonsStripRef.current, {
        contextEl: seasonsHeaderRef.current,
        startMargin: 36,
        includeHintClearance: true,
      });
      scrollElementIntoHorizontalFrame(seasonsStripRef.current, el, {
        margin: 28,
        snapToStart: focusedSeasonIndex <= 0,
        snapToEnd: focusedSeasonIndex >= series.seasons.length - 1,
      });
    }
  }, [activeZone, focusedSeasonIndex, series.seasons.length]);

  return (
    <section
      ref={viewRef}
      className="view-series-detail"
      aria-label={`${series.title} details`}
      style={{ '--series-accent': series.accentColor } as React.CSSProperties}
    >
      {/* Full-bleed theatrical backdrop */}
      <div className="detail-backdrop-wrap" aria-hidden="true">
        <img
          src={series.backdropUrl}
          alt=""
          className="detail-backdrop-img"
        />
        <div className="detail-backdrop-vignette" />
      </div>

      <div className="detail-content">
        {/* Top breadcrumb / back hint */}
        <div className="detail-topbar">
          <button
            type="button"
            className="detail-back-pill"
            onClick={onBack}
          >
            <kbd className="tv-glyph">{glyphs.back}</kbd>
            <span>Back</span>
          </button>
          <span className="detail-topbar-meta">
            <Film size={15} aria-hidden="true" />
            <span>{series.categoryLabel}</span>
          </span>
        </div>

        {/* Hero series info */}
        <header className="detail-hero">
          <div className="detail-badges">
            {series.badge ? (
              <span className="detail-badge detail-badge--brand">{series.badge}</span>
            ) : null}
            <span className="detail-badge">{series.categoryLabel}</span>
            <span className="detail-badge">{series.yearRange}</span>
            <span className="detail-badge">
              {series.seasonCount} {series.seasonCount === 1 ? 'Season' : 'Seasons'}
            </span>
            <span className="detail-badge">
              {series.episodeCount} {series.episodeCount === 1 ? 'Episode' : 'Episodes'}
            </span>
          </div>

          <h1 className="detail-title">{series.title}</h1>
          {series.tagline ? <p className="detail-tagline">{series.tagline}</p> : null}
          <p className="detail-synopsis">{series.description}</p>

          {series.cast && series.cast.length > 0 ? (
            <div className="detail-cast-row" aria-label="Featured cast">
              <span className="detail-cast-label">
                <Users size={15} aria-hidden="true" />
                <span>Featuring</span>
              </span>
              <div className="detail-cast-pills">
                {series.cast.map((member) => (
                  <span key={member} className="detail-cast-pill">
                    {member}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {/* Primary Action Row */}
          <div className="detail-actions" role="group" aria-label="Series actions">
            <button
              type="button"
              className={`detail-action-btn detail-action-btn--primary ${
                activeZone === 'detail-actions' && focusedActionIndex === 0 ? 'is-focused' : ''
              }`}
              data-focused={activeZone === 'detail-actions' && focusedActionIndex === 0}
              onClick={onPlayPrimary}
              onMouseEnter={() => onFocusAction(0)}
            >
              {primaryEpisodeInfo.isResume ? (
                <RotateCcw size={20} strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <Play size={20} fill="currentColor" aria-hidden="true" />
              )}
              <span>{primaryEpisodeInfo.label}</span>
              <kbd className="tv-glyph tv-glyph--dark">{glyphs.select}</kbd>
            </button>

            <button
              type="button"
              className={`detail-action-btn detail-action-btn--secondary ${
                isInMyList ? 'is-active' : ''
              } ${activeZone === 'detail-actions' && focusedActionIndex === 1 ? 'is-focused' : ''}`}
              data-focused={activeZone === 'detail-actions' && focusedActionIndex === 1}
              onClick={onToggleMyList}
              onMouseEnter={() => onFocusAction(1)}
            >
              {isInMyList ? (
                <Check size={20} strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <Plus size={20} strokeWidth={2.5} aria-hidden="true" />
              )}
              <span>{isInMyList ? 'In My List' : 'My List'}</span>
            </button>
          </div>
        </header>

        {/* Season Picker */}
        <div className="detail-seasons-section">
          <div className="detail-section-header" ref={seasonsHeaderRef}>
            <h2 className="detail-section-title">Seasons</h2>
            <div className="detail-bumper-hints" aria-hidden="true">
              <kbd className="tv-glyph">{glyphs.tabPrev}</kbd>
              <span className="detail-bumper-sep">/</span>
              <kbd className="tv-glyph">{glyphs.tabNext}</kbd>
              <span className="detail-bumper-label">Switch Season</span>
            </div>
          </div>

          <div
            className="detail-seasons-strip"
            ref={seasonsStripRef}
            role="tablist"
            aria-label="Seasons"
          >
            {series.seasons.map((season, idx) => {
              const isSelected = idx === safeSeasonIndex;
              const isFocused =
                activeZone === 'detail-seasons' && focusedSeasonIndex === idx;
              return (
                <button
                  key={season.number}
                  ref={(el) => {
                    seasonRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`detail-season-pill ${isSelected ? 'is-selected' : ''} ${
                    isFocused ? 'is-focused' : ''
                  }`}
                  data-focused={isFocused}
                  onClick={() => {
                    onFocusSeason(idx);
                    onSelectSeason(idx);
                  }}
                  onMouseEnter={() => onFocusSeason(idx)}
                >
                  <span className="detail-season-name">
                    {season.title || `Season ${season.number}`}
                  </span>
                  <span className="detail-season-meta">
                    {season.year} · {season.episodes.length} ep
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Episode List */}
        <div className="detail-episodes-section">
          <div className="detail-section-header" ref={episodesHeaderRef}>
            <h2 className="detail-section-title">
              {activeSeason
                ? `${activeSeason.title || `Season ${activeSeason.number}`} Episodes`
                : 'Episodes'}
            </h2>
            <span className="detail-episode-count">
              {episodes.length} {episodes.length === 1 ? 'Episode' : 'Episodes'}
            </span>
          </div>

          <div className="detail-episodes-list" role="list">
            {episodes.map((episode, idx) => {
              const isFocused =
                activeZone === 'detail-episodes' && focusedEpisodeIndex === idx;
              const progress = getProgressPercent(episode);
              const remainingLabel = getRemainingLabel(episode);

              return (
                <button
                  key={episode.id}
                  ref={(el) => {
                    episodeRefs.current[idx] = el;
                  }}
                  type="button"
                  role="listitem"
                  className={`detail-episode-card ${isFocused ? 'is-focused' : ''}`}
                  data-focused={isFocused}
                  onClick={() => {
                    onFocusEpisode(idx);
                    onPlayEpisode(episode);
                  }}
                  onMouseEnter={() => onFocusEpisode(idx)}
                >
                  <div className="detail-episode-thumb-wrap">
                    <img
                      src={episode.thumbnailUrl}
                      alt={episode.title}
                      className="detail-episode-thumb"
                      loading="lazy"
                    />
                    {episode.isNew ? (
                      <span className="detail-episode-new-badge">NEW</span>
                    ) : null}
                    <span className="detail-episode-duration-pill">
                      {formatDuration(episode.durationSeconds)}
                    </span>
                    {progress > 0 ? (
                      <div className="detail-episode-progress-track" aria-hidden="true">
                        <div
                          className="detail-episode-progress-fill"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    ) : null}
                  </div>

                  <div className="detail-episode-body">
                    <div className="detail-episode-meta-row">
                      <span className="detail-episode-code">
                        S{episode.seasonNumber}E{episode.episodeNumber}
                      </span>
                      <span className="detail-episode-meta-item">
                        <Clock size={13} aria-hidden="true" />
                        <span>{formatDuration(episode.durationSeconds)}</span>
                      </span>
                      <span className="detail-episode-meta-item">
                        {episode.releaseDate}
                      </span>
                      {episode.contentRating ? (
                        <span className="detail-episode-rating">
                          {episode.contentRating}
                        </span>
                      ) : null}
                      {remainingLabel ? (
                        <span className="detail-episode-remaining">{remainingLabel}</span>
                      ) : null}
                    </div>

                    <h3 className="detail-episode-title">{episode.title}</h3>
                    <p className="detail-episode-desc">{episode.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
