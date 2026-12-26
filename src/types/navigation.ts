export type InputAction =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'select'
  | 'back'
  | 'search'
  | 'secondary'
  | 'tabPrev'
  | 'tabNext'
  | 'seekBack'
  | 'seekForward'
  | 'volumeDown'
  | 'volumeUp'
  | 'menu'
  | 'playPause';

export type InputSource = 'keyboard' | 'gamepad' | 'pointer';

export interface InputEventPayload {
  action: InputAction;
  source: InputSource;
  repeat: boolean;
  timestamp: number;
}

export type FocusZoneId =
  | 'rail'
  | 'hero'
  | 'shelves'
  | 'browse-filters'
  | 'browse-grid'
  | 'mylist-grid'
  | 'detail-actions'
  | 'detail-seasons'
  | 'detail-episodes'
  | 'search-keyboard'
  | 'search-results'
  | 'player-hud'
  | 'settings-drawer'
  | 'signin-modal';

export interface FocusTarget {
  zone: FocusZoneId;
  row: number;
  col: number;
}

export interface GlyphLabels {
  select: string;
  back: string;
  search: string;
  secondary: string;
  tabPrev: string;
  tabNext: string;
  triggerPrev: string;
  triggerNext: string;
  menu: string;
  dpad: string;
}
