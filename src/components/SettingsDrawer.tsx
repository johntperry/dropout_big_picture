import { useEffect, useRef } from 'react';
import {
  ChevronRight,
  Gamepad2,
  LogIn,
  LogOut,
  Monitor,
  PlaySquare,
  RefreshCw,
  Settings,
  Sparkles,
  Subtitles,
  Type,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  AuthSession,
  CaptionSize,
  DisplayScale,
  GlyphStyle,
  ResolvedDisplayScale,
} from '@/types/catalog';
import type { GlyphLabels } from '@/types/navigation';

export const SETTINGS_ROW_COUNT = 8;

export interface SettingsDrawerProps {
  isOpen: boolean;
  focusedIndex: number;
  settings: AppSettings;
  resolvedDisplayScale: ResolvedDisplayScale;
  session: AuthSession;
  glyphs: GlyphLabels;
  providerLabel: string;
  onUpdateSetting: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ) => void;
  onOpenSignIn: () => void;
  onSignOut: () => void;
  onReload: () => void;
  onClose: () => void;
  onHoverIndex: (idx: number) => void;
}

const DISPLAY_SCALE_ORDER: DisplayScale[] = ['auto', 'handheld', 'tv', 'compact'];
const RESOLVED_SCALE_SHORT: Record<ResolvedDisplayScale, string> = {
  handheld: 'Handheld',
  tv: 'TV',
  compact: 'Compact',
};
const DISPLAY_SCALE_LABELS: Record<ResolvedDisplayScale, string> = {
  handheld: 'Handheld (Steam Deck)',
  tv: 'Living Room TV',
  compact: 'Compact',
};

const GLYPH_STYLE_ORDER: GlyphStyle[] = [
  'steamdeck',
  'xbox',
  'playstation',
  'keyboard',
];
const GLYPH_STYLE_LABELS: Record<GlyphStyle, string> = {
  steamdeck: 'Steam Deck',
  xbox: 'Xbox',
  playstation: 'PlayStation',
  keyboard: 'Keyboard',
};

const CAPTION_SIZE_ORDER: CaptionSize[] = ['small', 'medium', 'large', 'xlarge'];
const CAPTION_SIZE_LABELS: Record<CaptionSize, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  xlarge: 'Extra Large',
};

function nextInCycle<T>(items: readonly T[], current: T): T {
  const idx = items.indexOf(current);
  return items[(idx + 1) % items.length] ?? items[0];
}

export function SettingsDrawer({
  isOpen,
  focusedIndex,
  settings,
  resolvedDisplayScale,
  session,
  glyphs,
  providerLabel,
  onUpdateSetting,
  onOpenSignIn,
  onSignOut,
  onReload,
  onClose,
  onHoverIndex,
}: SettingsDrawerProps) {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!isOpen) return;
    const container = bodyRef.current;
    if (!container) return;

    if (focusedIndex <= 0) {
      container.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (focusedIndex >= SETTINGS_ROW_COUNT - 1) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      return;
    }

    const el = rowRefs.current[focusedIndex];
    if (!el) return;

    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const margin = 32;

    if (elRect.top - margin < containerRect.top) {
      const delta = elRect.top - margin - containerRect.top;
      container.scrollTo({
        top: Math.max(0, container.scrollTop + delta),
        behavior: 'smooth',
      });
    } else if (elRect.bottom + margin > containerRect.bottom) {
      const delta = elRect.bottom + margin - containerRect.bottom;
      container.scrollTo({
        top: Math.min(container.scrollHeight, container.scrollTop + delta),
        behavior: 'smooth',
      });
    }
  }, [isOpen, focusedIndex]);

  const displayScaleLabel =
    settings.displayScale === 'auto'
      ? `Auto (${RESOLVED_SCALE_SHORT[resolvedDisplayScale]})`
      : DISPLAY_SCALE_LABELS[settings.displayScale];

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="settings-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Big Picture Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <aside className="settings-drawer">
        {/* Header */}
        <header className="settings-header">
          <div className="settings-title-group">
            <span className="settings-icon-badge" aria-hidden="true">
              <Settings size={20} />
            </span>
            <div>
              <h2 className="settings-title">Quick Settings</h2>
              <p className="settings-subtitle">Dropout Big Picture</p>
            </div>
          </div>
          <button
            type="button"
            className="settings-close-btn"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={20} />
          </button>
        </header>

        {/* Scrollable Sections */}
        <div className="settings-body" ref={bodyRef}>
          {/* Account Section */}
          <div className="settings-section">
            <h3 className="settings-section-label">Account</h3>

            <div className="settings-account-card">
              <div className="settings-account-avatar" aria-hidden="true">
                <UserCheck size={20} />
              </div>
              <div className="settings-account-info">
                <span className="settings-account-name">
                  {session.authenticated
                    ? session.displayName || session.email || 'Dropout Member'
                    : 'Not Signed In'}
                </span>
                <span className="settings-account-meta">
                  {session.authenticated
                    ? `${session.email ?? 'Official Session'} · ${
                        session.subscriptionStatus === 'active'
                          ? 'Active Subscription'
                          : session.subscriptionStatus
                      }`
                    : 'Sign in with your Dropout.tv magic link'}
                </span>
              </div>
            </div>

            {/* Row 0: Sign In / Sign Out */}
            <button
              ref={(el) => {
                rowRefs.current[0] = el;
              }}
              type="button"
              className={`settings-row ${focusedIndex === 0 ? 'is-focused' : ''}`}
              data-focused={focusedIndex === 0}
              onClick={() => {
                onHoverIndex(0);
                if (session.authenticated) {
                  onSignOut();
                } else {
                  onOpenSignIn();
                }
              }}
              onMouseEnter={() => onHoverIndex(0)}
            >
              <span className="settings-row-left">
                {session.authenticated ? (
                  <LogOut size={18} aria-hidden="true" />
                ) : (
                  <LogIn size={18} aria-hidden="true" />
                )}
                <span className="settings-row-text">
                  <span className="settings-row-title">
                    {session.authenticated ? 'Sign Out' : 'Sign In to Dropout'}
                  </span>
                  <span className="settings-row-desc">
                    {session.authenticated
                      ? 'Clear local session credentials'
                      : 'Email magic sign-in link'}
                  </span>
                </span>
              </span>
              <ChevronRight size={18} className="settings-row-chevron" aria-hidden="true" />
            </button>
          </div>

          {/* Display & Controls Section */}
          <div className="settings-section">
            <h3 className="settings-section-label">Display &amp; Controls</h3>

            {/* Row 1: Display Scale */}
            <button
              ref={(el) => {
                rowRefs.current[1] = el;
              }}
              type="button"
              className={`settings-row ${focusedIndex === 1 ? 'is-focused' : ''}`}
              data-focused={focusedIndex === 1}
              onClick={() => {
                onHoverIndex(1);
                onUpdateSetting(
                  'displayScale',
                  nextInCycle(DISPLAY_SCALE_ORDER, settings.displayScale)
                );
              }}
              onMouseEnter={() => onHoverIndex(1)}
            >
              <span className="settings-row-left">
                <Monitor size={18} aria-hidden="true" />
                <span className="settings-row-text">
                  <span className="settings-row-title">Display Scale</span>
                  <span className="settings-row-desc">UI density for TV or Deck</span>
                </span>
              </span>
              <span className="settings-value-pill">{displayScaleLabel}</span>
            </button>

            {/* Row 2: Controller Prompts */}
            <button
              ref={(el) => {
                rowRefs.current[2] = el;
              }}
              type="button"
              className={`settings-row ${focusedIndex === 2 ? 'is-focused' : ''}`}
              data-focused={focusedIndex === 2}
              onClick={() => {
                onHoverIndex(2);
                onUpdateSetting(
                  'glyphStyle',
                  nextInCycle(GLYPH_STYLE_ORDER, settings.glyphStyle)
                );
              }}
              onMouseEnter={() => onHoverIndex(2)}
            >
              <span className="settings-row-left">
                <Gamepad2 size={18} aria-hidden="true" />
                <span className="settings-row-text">
                  <span className="settings-row-title">Controller Prompts</span>
                  <span className="settings-row-desc">On-screen button glyphs</span>
                </span>
              </span>
              <span className="settings-value-pill">
                {GLYPH_STYLE_LABELS[settings.glyphStyle]}
              </span>
            </button>
          </div>

          {/* Playback Section */}
          <div className="settings-section">
            <h3 className="settings-section-label">Playback &amp; Accessibility</h3>

            {/* Row 3: Autoplay Next */}
            <button
              ref={(el) => {
                rowRefs.current[3] = el;
              }}
              type="button"
              className={`settings-row ${focusedIndex === 3 ? 'is-focused' : ''}`}
              data-focused={focusedIndex === 3}
              aria-pressed={settings.autoplayNext}
              onClick={() => {
                onHoverIndex(3);
                onUpdateSetting('autoplayNext', !settings.autoplayNext);
              }}
              onMouseEnter={() => onHoverIndex(3)}
            >
              <span className="settings-row-left">
                <PlaySquare size={18} aria-hidden="true" />
                <span className="settings-row-text">
                  <span className="settings-row-title">Autoplay Next Episode</span>
                  <span className="settings-row-desc">Countdown binge queue</span>
                </span>
              </span>
              <span
                className={`settings-toggle ${settings.autoplayNext ? 'is-on' : ''}`}
                aria-hidden="true"
              >
                <span className="settings-toggle-knob" />
              </span>
            </button>

            {/* Row 4: Default Captions */}
            <button
              ref={(el) => {
                rowRefs.current[4] = el;
              }}
              type="button"
              className={`settings-row ${focusedIndex === 4 ? 'is-focused' : ''}`}
              data-focused={focusedIndex === 4}
              aria-pressed={settings.captionsDefault}
              onClick={() => {
                onHoverIndex(4);
                onUpdateSetting('captionsDefault', !settings.captionsDefault);
              }}
              onMouseEnter={() => onHoverIndex(4)}
            >
              <span className="settings-row-left">
                <Subtitles size={18} aria-hidden="true" />
                <span className="settings-row-text">
                  <span className="settings-row-title">Default Captions</span>
                  <span className="settings-row-desc">Start playback with English CC</span>
                </span>
              </span>
              <span
                className={`settings-toggle ${settings.captionsDefault ? 'is-on' : ''}`}
                aria-hidden="true"
              >
                <span className="settings-toggle-knob" />
              </span>
            </button>

            {/* Row 5: Caption Size */}
            <button
              ref={(el) => {
                rowRefs.current[5] = el;
              }}
              type="button"
              className={`settings-row ${focusedIndex === 5 ? 'is-focused' : ''}`}
              data-focused={focusedIndex === 5}
              onClick={() => {
                onHoverIndex(5);
                onUpdateSetting(
                  'captionSize',
                  nextInCycle(CAPTION_SIZE_ORDER, settings.captionSize)
                );
              }}
              onMouseEnter={() => onHoverIndex(5)}
            >
              <span className="settings-row-left">
                <Type size={18} aria-hidden="true" />
                <span className="settings-row-text">
                  <span className="settings-row-title">Caption Size</span>
                  <span className="settings-row-desc">Closed-caption text scale</span>
                </span>
              </span>
              <span className="settings-value-pill">
                {CAPTION_SIZE_LABELS[settings.captionSize]}
              </span>
            </button>

            {/* Row 6: Reduced Motion */}
            <button
              ref={(el) => {
                rowRefs.current[6] = el;
              }}
              type="button"
              className={`settings-row ${focusedIndex === 6 ? 'is-focused' : ''}`}
              data-focused={focusedIndex === 6}
              aria-pressed={settings.reducedMotion}
              onClick={() => {
                onHoverIndex(6);
                onUpdateSetting('reducedMotion', !settings.reducedMotion);
              }}
              onMouseEnter={() => onHoverIndex(6)}
            >
              <span className="settings-row-left">
                <Sparkles size={18} aria-hidden="true" />
                <span className="settings-row-text">
                  <span className="settings-row-title">Reduced Motion</span>
                  <span className="settings-row-desc">Minimize animations &amp; Ken Burns</span>
                </span>
              </span>
              <span
                className={`settings-toggle ${settings.reducedMotion ? 'is-on' : ''}`}
                aria-hidden="true"
              >
                <span className="settings-toggle-knob" />
              </span>
            </button>
          </div>

          {/* System Section */}
          <div className="settings-section">
            <h3 className="settings-section-label">System</h3>

            {/* Row 7: Reload Frontend */}
            <button
              ref={(el) => {
                rowRefs.current[7] = el;
              }}
              type="button"
              className={`settings-row ${focusedIndex === 7 ? 'is-focused' : ''}`}
              data-focused={focusedIndex === 7}
              onClick={() => {
                onHoverIndex(7);
                onReload();
              }}
              onMouseEnter={() => onHoverIndex(7)}
            >
              <span className="settings-row-left">
                <RefreshCw size={18} aria-hidden="true" />
                <span className="settings-row-text">
                  <span className="settings-row-title">Reload Frontend</span>
                  <span className="settings-row-desc">Refresh catalog &amp; session state</span>
                </span>
              </span>
              <ChevronRight size={18} className="settings-row-chevron" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Footer with Adapter Info & Controller Hints */}
        <footer className="settings-footer">
          <div className="settings-provider-badge">{providerLabel}</div>
          <div className="settings-footer-hints">
            <span>
              <kbd className="tv-glyph">{glyphs.select}</kbd> Toggle
            </span>
            <span>
              <kbd className="tv-glyph">{glyphs.back}</kbd> Close
            </span>
          </div>
        </footer>
      </aside>
    </div>
  );
}
