import {
  Bookmark,
  Home,
  PlayCircle,
  Power,
  Search,
  Settings,
  Tv,
  User,
} from 'lucide-react';
import type { AuthSession, NavSection } from '@/types/catalog';
import { BrandMark } from './BrandMark';

export const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'search', label: 'Search' },
  { id: 'home', label: 'Home' },
  { id: 'series', label: 'Series' },
  { id: 'continue', label: 'Continue Watching' },
  { id: 'mylist', label: 'My List' },
  { id: 'settings', label: 'Settings' },
  { id: 'exit', label: 'Exit Big Picture' },
];

export interface NavRailProps {
  activeSection: NavSection;
  focusedIndex: number;
  isFocused: boolean;
  session: AuthSession;
  onSelect: (section: NavSection) => void;
  onFocusIndex: (index: number) => void;
}

function renderNavIcon(id: NavSection) {
  const iconProps = { size: 22, strokeWidth: 2.2, 'aria-hidden': true as const };
  switch (id) {
    case 'search':
      return <Search {...iconProps} />;
    case 'home':
      return <Home {...iconProps} />;
    case 'series':
      return <Tv {...iconProps} />;
    case 'continue':
      return <PlayCircle {...iconProps} />;
    case 'mylist':
      return <Bookmark {...iconProps} />;
    case 'settings':
      return <Settings {...iconProps} />;
    case 'exit':
      return <Power {...iconProps} />;
  }
}

export function NavRail({
  activeSection,
  focusedIndex,
  isFocused,
  session,
  onSelect,
  onFocusIndex,
}: NavRailProps) {
  const displayName =
    session.displayName ||
    session.email ||
    (session.mode === 'mock' ? 'Dropout Member' : 'Sign In');

  const initial = displayName.trim().charAt(0).toUpperCase();

  const statusText = !session.authenticated
    ? 'Signed Out'
    : session.mode === 'live'
      ? 'Dropout Live'
      : 'Preview Mode';

  const statusDotClass = !session.authenticated
    ? 'nav-rail__status-dot'
    : session.mode === 'live'
      ? 'nav-rail__status-dot nav-rail__status-dot--active'
      : 'nav-rail__status-dot nav-rail__status-dot--mock';

  return (
    <>
      <div
        className={`nav-rail-scrim${isFocused ? ' nav-rail-scrim--visible' : ''}`}
        aria-hidden="true"
      />
      <nav
        className={`nav-rail${isFocused ? ' nav-rail--expanded' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="nav-rail__top">
          <BrandMark expanded={isFocused} />
        </div>

        <ul className="nav-rail__list" role="menubar" aria-orientation="vertical">
          {NAV_ITEMS.map((item, idx) => {
            const isActive = activeSection === item.id;
            const isDanger = item.id === 'exit';
            const itemFocused = isFocused && focusedIndex === idx;
            const classes = [
              'nav-rail__item',
              isDanger ? 'nav-rail__item--danger' : '',
              isActive ? 'nav-rail__item--active' : '',
              itemFocused ? 'nav-rail__item--focused' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <li key={item.id} role="none">
                <button
                  type="button"
                  role="menuitem"
                  className={classes}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelect(item.id)}
                  onMouseEnter={() => onFocusIndex(idx)}
                >
                  <span className="nav-rail__indicator" aria-hidden="true" />
                  <span className="nav-rail__icon">{renderNavIcon(item.id)}</span>
                  <span className="nav-rail__label">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="nav-rail__footer">
          <div className="nav-rail__account" title={`${displayName} · ${statusText}`}>
            <div className="nav-rail__avatar" aria-hidden="true">
              {session.authenticated && initial ? initial : <User size={16} strokeWidth={2.2} />}
              <span className={statusDotClass} />
            </div>
            <div className="nav-rail__account-meta">
              <span className="nav-rail__account-name">{displayName}</span>
              <span
                className={`nav-rail__account-sub${
                  session.authenticated ? ' nav-rail__account-sub--active' : ''
                }`}
              >
                {statusText}
              </span>
            </div>
          </div>
        </div>
      </nav>
    </>
  );
}
