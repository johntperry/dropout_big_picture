import { Delete, Keyboard, Search, Space, Trash2 } from 'lucide-react';

export const OSK_COLUMNS = 7;

export const KEYBOARD_ROWS: string[][] = [
  ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
  ['H', 'I', 'J', 'K', 'L', 'M', 'N'],
  ['O', 'P', 'Q', 'R', 'S', 'T', 'U'],
  ['V', 'W', 'X', 'Y', 'Z', '-', "'"],
  ['1', '2', '3', '4', '5', '6', '7'],
  ['8', '9', '0', ',', '.', '&', '?'],
  ['SPACE', 'BACK', 'CLEAR', 'SEARCH'],
];

const CHAR_TO_ACTION_COL = [0, 0, 1, 1, 2, 3, 3] as const;
const ACTION_TO_CHAR_COL = [0, 2, 4, 6] as const;

export function mapOskVerticalCol(
  fromRow: number,
  toRow: number,
  col: number
): number {
  const fromLen = KEYBOARD_ROWS[fromRow]?.length ?? OSK_COLUMNS;
  const toLen = KEYBOARD_ROWS[toRow]?.length ?? OSK_COLUMNS;
  const clamped = Math.max(0, Math.min(fromLen - 1, col));

  if (fromLen === toLen) {
    return clamped;
  }
  if (fromLen === OSK_COLUMNS && toLen === ACTION_TO_CHAR_COL.length) {
    return CHAR_TO_ACTION_COL[clamped] ?? 0;
  }
  if (fromLen === ACTION_TO_CHAR_COL.length && toLen === OSK_COLUMNS) {
    return ACTION_TO_CHAR_COL[clamped] ?? 0;
  }
  return Math.max(
    0,
    Math.min(
      toLen - 1,
      Math.round((clamped / Math.max(1, fromLen - 1)) * (toLen - 1))
    )
  );
}

export interface OnScreenKeyboardProps {
  isFocused: boolean;
  focusedRow: number;
  focusedCol: number;
  hasSteamKeyboard?: boolean;
  onKeyPress: (key: string) => void;
  onOpenSteamKeyboard?: () => void;
  onHoverKey?: (row: number, col: number) => void;
}

function renderKeyContent(key: string) {
  switch (key) {
    case 'SPACE':
      return (
        <span className="osk-key-action-label">
          <Space size={15} aria-hidden="true" />
          <span>Space</span>
        </span>
      );
    case 'BACK':
      return (
        <span className="osk-key-action-label">
          <Delete size={15} aria-hidden="true" />
          <span>Back</span>
        </span>
      );
    case 'CLEAR':
      return (
        <span className="osk-key-action-label">
          <Trash2 size={14} aria-hidden="true" />
          <span>Clear</span>
        </span>
      );
    case 'SEARCH':
      return (
        <span className="osk-key-action-label">
          <Search size={14} aria-hidden="true" />
          <span>Search</span>
        </span>
      );
    default:
      return <span>{key}</span>;
  }
}

export function OnScreenKeyboard({
  isFocused,
  focusedRow,
  focusedCol,
  hasSteamKeyboard = false,
  onKeyPress,
  onOpenSteamKeyboard,
  onHoverKey,
}: OnScreenKeyboardProps) {
  return (
    <div
      className={`osk-container ${isFocused ? 'is-zone-active' : ''}`}
      role="group"
      aria-label="On-screen keyboard"
    >
      <div className="osk-grid">
        {KEYBOARD_ROWS.map((row, rowIdx) => {
          const isActionRow = rowIdx === KEYBOARD_ROWS.length - 1;
          return row.map((key, colIdx) => {
            const isKeyFocused =
              isFocused && focusedRow === rowIdx && focusedCol === colIdx;
            const keyModifier = isActionRow
              ? key === 'SEARCH'
                ? 'osk-key--action osk-key--search'
                : 'osk-key--action'
              : 'osk-key--char';

            return (
              <button
                key={key}
                type="button"
                className={`osk-key ${keyModifier} ${isKeyFocused ? 'is-focused' : ''}`}
                data-focused={isKeyFocused}
                aria-label={key}
                onClick={() => {
                  onHoverKey?.(rowIdx, colIdx);
                  onKeyPress(key);
                }}
                onMouseEnter={() => onHoverKey?.(rowIdx, colIdx)}
              >
                {renderKeyContent(key)}
              </button>
            );
          });
        })}
      </div>

      {hasSteamKeyboard && onOpenSteamKeyboard ? (
        <button
          type="button"
          className="osk-steam-btn"
          onClick={onOpenSteamKeyboard}
        >
          <Keyboard size={16} aria-hidden="true" />
          <span>Open SteamOS System Keyboard</span>
        </button>
      ) : null}
    </div>
  );
}
