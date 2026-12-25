import { Delete, Keyboard, Search, Space, Trash2 } from 'lucide-react';

export const KEYBOARD_ROWS: string[][] = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
  ['SPACE', 'BACK', 'CLEAR', 'SEARCH'],
];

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
          <Space size={16} aria-hidden="true" />
          <span>Space</span>
        </span>
      );
    case 'BACK':
      return (
        <span className="osk-key-action-label">
          <Delete size={16} aria-hidden="true" />
          <span>Back</span>
        </span>
      );
    case 'CLEAR':
      return (
        <span className="osk-key-action-label">
          <Trash2 size={15} aria-hidden="true" />
          <span>Clear</span>
        </span>
      );
    case 'SEARCH':
      return (
        <span className="osk-key-action-label">
          <Search size={15} aria-hidden="true" />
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
      <div className="osk-rows">
        {KEYBOARD_ROWS.map((row, rowIdx) => {
          const isActionRow = rowIdx === KEYBOARD_ROWS.length - 1;
          return (
            <div
              key={rowIdx}
              className={`osk-row ${isActionRow ? 'osk-row--actions' : ''}`}
            >
              {row.map((key, colIdx) => {
                const isKeyFocused =
                  isFocused && focusedRow === rowIdx && focusedCol === colIdx;
                const keyModifier =
                  key === 'SPACE'
                    ? 'osk-key--space'
                    : key === 'SEARCH'
                      ? 'osk-key--search'
                      : isActionRow
                        ? 'osk-key--action'
                        : '';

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
              })}
            </div>
          );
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
