// @ts-ignore -- bun:test is provided at runtime by Bun
import { describe, expect, test } from 'bun:test';
import {
  GLYPH_SETS,
  InputManager,
  STANDARD_GAMEPAD_BUTTON_MAP,
  clampIndex,
  computeStickAction,
  detectDisplayScale,
  detectGamepadGlyphStyle,
  getGlyphLabels,
  getInputManager,
  mapKeyToAction,
  moveGridIndex,
} from '@/navigation';
import {
  KEYBOARD_ROWS,
  OSK_COLUMNS,
  mapOskVerticalCol,
} from '@/components/OnScreenKeyboard';
import type { InputEventPayload } from '@/types/navigation';

describe('mapKeyToAction', () => {
  test('maps directional arrows, Enter, and Escape in normal mode', () => {
    expect(mapKeyToAction('ArrowUp')).toBe('up');
    expect(mapKeyToAction('ArrowDown')).toBe('down');
    expect(mapKeyToAction('ArrowLeft')).toBe('left');
    expect(mapKeyToAction('ArrowRight')).toBe('right');
    expect(mapKeyToAction('Enter')).toBe('select');
    expect(mapKeyToAction('Escape')).toBe('back');
  });

  test('maps WASD and shortcut keys when not in a text input', () => {
    expect(mapKeyToAction('w')).toBe('up');
    expect(mapKeyToAction('W')).toBe('up');
    expect(mapKeyToAction('s')).toBe('down');
    expect(mapKeyToAction('S')).toBe('down');
    expect(mapKeyToAction('a')).toBe('left');
    expect(mapKeyToAction('A')).toBe('left');
    expect(mapKeyToAction('d')).toBe('right');
    expect(mapKeyToAction('D')).toBe('right');
    expect(mapKeyToAction(' ')).toBe('select');
    expect(mapKeyToAction('Spacebar')).toBe('select');
    expect(mapKeyToAction('Backspace')).toBe('back');
    expect(mapKeyToAction('/')).toBe('search');
    expect(mapKeyToAction('y')).toBe('secondary');
    expect(mapKeyToAction('Y')).toBe('secondary');
    expect(mapKeyToAction('[')).toBe('tabPrev');
    expect(mapKeyToAction(']')).toBe('tabNext');
    expect(mapKeyToAction('j')).toBe('seekBack');
    expect(mapKeyToAction('L')).toBe('seekForward');
    expect(mapKeyToAction('-')).toBe('volumeDown');
    expect(mapKeyToAction('=')).toBe('volumeUp');
    expect(mapKeyToAction('m')).toBe('menu');
    expect(mapKeyToAction('M')).toBe('menu');
    expect(mapKeyToAction('F1')).toBe('menu');
    expect(mapKeyToAction('k')).toBe('playPause');
    expect(mapKeyToAction('K')).toBe('playPause');
    expect(mapKeyToAction('MediaPlayPause')).toBe('playPause');
  });

  test('suppresses typing and shortcut keys while preserving arrows/Enter/Escape in text input mode', () => {
    const opts = { isTextInput: true };
    expect(mapKeyToAction('ArrowUp', opts)).toBe('up');
    expect(mapKeyToAction('ArrowDown', opts)).toBe('down');
    expect(mapKeyToAction('ArrowLeft', opts)).toBe('left');
    expect(mapKeyToAction('ArrowRight', opts)).toBe('right');
    expect(mapKeyToAction('Enter', opts)).toBe('select');
    expect(mapKeyToAction('Escape', opts)).toBe('back');

    expect(mapKeyToAction('w', opts)).toBeNull();
    expect(mapKeyToAction('A', opts)).toBeNull();
    expect(mapKeyToAction('s', opts)).toBeNull();
    expect(mapKeyToAction('D', opts)).toBeNull();
    expect(mapKeyToAction(' ', opts)).toBeNull();
    expect(mapKeyToAction('Backspace', opts)).toBeNull();
    expect(mapKeyToAction('/', opts)).toBeNull();
    expect(mapKeyToAction('y', opts)).toBeNull();
    expect(mapKeyToAction('[', opts)).toBeNull();
    expect(mapKeyToAction(']', opts)).toBeNull();
    expect(mapKeyToAction('j', opts)).toBeNull();
    expect(mapKeyToAction('l', opts)).toBeNull();
    expect(mapKeyToAction('-', opts)).toBeNull();
    expect(mapKeyToAction('=', opts)).toBeNull();
    expect(mapKeyToAction('m', opts)).toBeNull();
    expect(mapKeyToAction('F1', opts)).toBeNull();
    expect(mapKeyToAction('k', opts)).toBeNull();
    expect(mapKeyToAction('MediaPlayPause', opts)).toBeNull();
  });

  test('returns null for unmapped keys', () => {
    expect(mapKeyToAction('Tab')).toBeNull();
    expect(mapKeyToAction('z')).toBeNull();
    expect(mapKeyToAction('Shift')).toBeNull();
  });
});

describe('computeStickAction', () => {
  test('returns null inside default deadzone (0.48)', () => {
    expect(computeStickAction(0, 0)).toBeNull();
    expect(computeStickAction(0.47, -0.47)).toBeNull();
    expect(computeStickAction(-0.2, 0.35)).toBeNull();
  });

  test('maps cardinal directions at or beyond deadzone', () => {
    expect(computeStickAction(-0.48, 0)).toBe('left');
    expect(computeStickAction(0.75, 0)).toBe('right');
    expect(computeStickAction(0, -0.8)).toBe('up');
    expect(computeStickAction(0, 0.5)).toBe('down');
  });

  test('picks dominant axis on diagonal inputs', () => {
    expect(computeStickAction(0.85, 0.52)).toBe('right');
    expect(computeStickAction(-0.9, -0.6)).toBe('left');
    expect(computeStickAction(0.5, -0.82)).toBe('up');
    expect(computeStickAction(-0.55, 0.78)).toBe('down');
    // Tie resolves deterministically to horizontal
    expect(computeStickAction(0.6, 0.6)).toBe('right');
    expect(computeStickAction(-0.6, -0.6)).toBe('left');
  });

  test('respects custom deadzone and ignores non-finite values', () => {
    expect(computeStickAction(0.3, 0, 0.25)).toBe('right');
    expect(computeStickAction(0.6, 0, 0.7)).toBeNull();
    expect(computeStickAction(Number.NaN, 0.9)).toBeNull();
    expect(computeStickAction(0.9, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('clampIndex', () => {
  test('clamps indices into valid bounds', () => {
    expect(clampIndex(-5, 10)).toBe(0);
    expect(clampIndex(0, 10)).toBe(0);
    expect(clampIndex(4, 10)).toBe(4);
    expect(clampIndex(10, 10)).toBe(9);
    expect(clampIndex(99, 10)).toBe(9);
  });

  test('handles empty/invalid lengths and non-finite indices safely', () => {
    expect(clampIndex(3, 0)).toBe(0);
    expect(clampIndex(3, -2)).toBe(0);
    expect(clampIndex(Number.NaN, 5)).toBe(0);
    expect(clampIndex(2.8, 5)).toBe(2);
  });
});

describe('moveGridIndex', () => {
  test('navigates all four directions inside a full 4x3 grid', () => {
    // Center cell (row 1, col 1 -> index 5)
    expect(moveGridIndex(5, 'left', 12, 4)).toEqual({ index: 4 });
    expect(moveGridIndex(5, 'right', 12, 4)).toEqual({ index: 6 });
    expect(moveGridIndex(5, 'up', 12, 4)).toEqual({ index: 1 });
    expect(moveGridIndex(5, 'down', 12, 4)).toEqual({ index: 9 });
  });

  test('signals left exit from column 0 and top exit from row 0', () => {
    expect(moveGridIndex(0, 'left', 12, 4)).toEqual({ index: 0, exited: 'left' });
    expect(moveGridIndex(4, 'left', 12, 4)).toEqual({ index: 4, exited: 'left' });
    expect(moveGridIndex(8, 'left', 12, 4)).toEqual({ index: 8, exited: 'left' });

    expect(moveGridIndex(0, 'up', 12, 4)).toEqual({ index: 0, exited: 'top' });
    expect(moveGridIndex(3, 'up', 12, 4)).toEqual({ index: 3, exited: 'top' });
  });

  test('signals bottom exit on last row and clamps at right edge', () => {
    expect(moveGridIndex(8, 'down', 12, 4)).toEqual({ index: 8, exited: 'bottom' });
    expect(moveGridIndex(11, 'down', 12, 4)).toEqual({ index: 11, exited: 'bottom' });

    expect(moveGridIndex(3, 'right', 12, 4)).toEqual({ index: 3 });
    expect(moveGridIndex(7, 'right', 12, 4)).toEqual({ index: 7 });
    expect(moveGridIndex(11, 'right', 12, 4)).toEqual({ index: 11 });
  });

  test('handles ragged last row deterministically', () => {
    // 6 items in 4 columns:
    // Row 0: [0, 1, 2, 3]
    // Row 1: [4, 5]
    expect(moveGridIndex(2, 'down', 6, 4)).toEqual({ index: 5 });
    expect(moveGridIndex(3, 'down', 6, 4)).toEqual({ index: 5 });
    expect(moveGridIndex(5, 'right', 6, 4)).toEqual({ index: 5 });
    expect(moveGridIndex(5, 'left', 6, 4)).toEqual({ index: 4 });
    expect(moveGridIndex(5, 'up', 6, 4)).toEqual({ index: 1 });
    expect(moveGridIndex(5, 'down', 6, 4)).toEqual({ index: 5, exited: 'bottom' });
  });

  test('handles single-column list and empty grid safely', () => {
    expect(moveGridIndex(0, 'left', 3, 1)).toEqual({ index: 0, exited: 'left' });
    expect(moveGridIndex(0, 'right', 3, 1)).toEqual({ index: 0 });
    expect(moveGridIndex(0, 'down', 3, 1)).toEqual({ index: 1 });
    expect(moveGridIndex(2, 'down', 3, 1)).toEqual({ index: 2, exited: 'bottom' });

    expect(moveGridIndex(0, 'left', 0, 4)).toEqual({ index: 0, exited: 'left' });
    expect(moveGridIndex(0, 'up', 0, 4)).toEqual({ index: 0, exited: 'top' });
    expect(moveGridIndex(0, 'down', 0, 4)).toEqual({ index: 0, exited: 'bottom' });
    expect(moveGridIndex(0, 'right', 0, 4)).toEqual({ index: 0 });
  });
});

describe('glyphs & detectGamepadGlyphStyle', () => {
  test('detects Steam Deck / Valve controllers', () => {
    expect(detectGamepadGlyphStyle('Steam Deck Controller')).toBe('steamdeck');
    expect(detectGamepadGlyphStyle('Valve Software Steam Virtual Gamepad')).toBe('steamdeck');
    expect(detectGamepadGlyphStyle('Gamepad (Vendor: 28de Product: 1205)')).toBe('steamdeck');
  });

  test('detects PlayStation / DualSense / DualShock controllers', () => {
    expect(detectGamepadGlyphStyle('DualSense Wireless Controller')).toBe('playstation');
    expect(detectGamepadGlyphStyle('Sony Interactive Entertainment DualShock 4')).toBe('playstation');
    expect(detectGamepadGlyphStyle('PlayStation 5 Controller')).toBe('playstation');
    expect(detectGamepadGlyphStyle('Wireless Controller (Vendor: 054c Product: 0ce6)')).toBe(
      'playstation',
    );
  });

  test('detects Xbox / Microsoft controllers', () => {
    expect(detectGamepadGlyphStyle('Xbox Wireless Controller')).toBe('xbox');
    expect(detectGamepadGlyphStyle('Microsoft X-Box 360 pad')).toBe('xbox');
    expect(detectGamepadGlyphStyle('XInput STANDARD GAMEPAD')).toBe('xbox');
    expect(detectGamepadGlyphStyle('Controller (Vendor: 045e Product: 02ea)')).toBe('xbox');
  });

  test('falls back to steamdeck for unknown or empty ids', () => {
    expect(detectGamepadGlyphStyle('Generic USB Gamepad')).toBe('steamdeck');
    expect(detectGamepadGlyphStyle('')).toBe('steamdeck');
  });

  test('returns complete glyph labels for all styles', () => {
    expect(getGlyphLabels('steamdeck')).toEqual(GLYPH_SETS.steamdeck);
    expect(getGlyphLabels('xbox')).toEqual(GLYPH_SETS.xbox);
    expect(getGlyphLabels('playstation')).toEqual(GLYPH_SETS.playstation);
    expect(getGlyphLabels('keyboard')).toEqual(GLYPH_SETS.keyboard);
    expect(getGlyphLabels('playstation').select).toBe('✕');
    expect(getGlyphLabels('steamdeck').menu).toBe('☰');
    expect(getGlyphLabels('xbox').tabPrev).toBe('LB');
    expect(getGlyphLabels('xbox').triggerPrev).toBe('LT');
    expect(getGlyphLabels('steamdeck').triggerNext).toBe('R2');
    expect(getGlyphLabels('keyboard').search).toBe('/');
    expect(STANDARD_GAMEPAD_BUTTON_MAP[6]).toBe('seekBack');
    expect(STANDARD_GAMEPAD_BUTTON_MAP[7]).toBe('seekForward');
    expect(STANDARD_GAMEPAD_BUTTON_MAP[8]).toBe('volumeDown');
    expect(STANDARD_GAMEPAD_BUTTON_MAP[9]).toBe('menu');
  });
});

describe('InputManager lifecycle', () => {
  test('subscribes, emits events, unsubscribes, and destroys cleanly without DOM', () => {
    const manager = new InputManager();
    const received: InputEventPayload[] = [];
    const unsubscribe = manager.subscribe((ev) => received.push(ev));

    manager.emit('select', 'gamepad', false);
    manager.emit('down', 'keyboard', true);
    expect(received.length).toBe(2);
    expect(received[0]?.action).toBe('select');
    expect(received[0]?.source).toBe('gamepad');
    expect(received[0]?.repeat).toBe(false);
    expect(received[1]?.action).toBe('down');
    expect(received[1]?.repeat).toBe(true);

    unsubscribe();
    manager.emit('back', 'keyboard', false);
    expect(received.length).toBe(2);

    manager.destroy();
  });

  test('getInputManager lazily returns a reusable singleton and recreates after destroy', () => {
    const a = getInputManager();
    const b = getInputManager();
    expect(a).toBe(b);
    a.destroy();
    const c = getInputManager();
    expect(c).not.toBe(a);
    c.destroy();
  });
});

describe('ortholinear OnScreenKeyboard layout & navigation', () => {
  test('uses uniform 7-column YouTube Leanback ortholinear character rows wrapping at G', () => {
    const charRows = KEYBOARD_ROWS.slice(0, -1);
    expect(OSK_COLUMNS).toBe(7);
    expect(charRows.length).toBe(6);
    expect(charRows[0]).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    expect(charRows[1]).toEqual(['H', 'I', 'J', 'K', 'L', 'M', 'N']);
    expect(charRows[2]).toEqual(['O', 'P', 'Q', 'R', 'S', 'T', 'U']);
    expect(charRows[3]).toEqual(['V', 'W', 'X', 'Y', 'Z', '-', "'"]);
    for (const row of charRows) {
      expect(row.length).toBe(OSK_COLUMNS);
    }
    const flatChars = charRows.flat();
    expect(flatChars.length).toBe(42);
    expect(new Set(flatChars).size).toBe(42);
    expect(KEYBOARD_ROWS[KEYBOARD_ROWS.length - 1]).toEqual([
      'SPACE',
      'BACK',
      'CLEAR',
      'SEARCH',
    ]);
  });

  test('preserves exact column alignment vertically across character rows and maps cleanly to actions', () => {
    for (let col = 0; col < OSK_COLUMNS; col += 1) {
      expect(mapOskVerticalCol(0, 1, col)).toBe(col);
      expect(mapOskVerticalCol(4, 5, col)).toBe(col);
      expect(mapOskVerticalCol(5, 4, col)).toBe(col);
    }

    // Aligned 7 -> 4 mapping into action row
    expect(mapOskVerticalCol(5, 6, 0)).toBe(0);
    expect(mapOskVerticalCol(5, 6, 1)).toBe(0);
    expect(mapOskVerticalCol(5, 6, 2)).toBe(1);
    expect(mapOskVerticalCol(5, 6, 3)).toBe(1);
    expect(mapOskVerticalCol(5, 6, 4)).toBe(2);
    expect(mapOskVerticalCol(5, 6, 5)).toBe(3);
    expect(mapOskVerticalCol(5, 6, 6)).toBe(3);

    // Symmetric 4 -> 7 mapping back from action row
    expect(mapOskVerticalCol(6, 5, 0)).toBe(0);
    expect(mapOskVerticalCol(6, 5, 1)).toBe(2);
    expect(mapOskVerticalCol(6, 5, 2)).toBe(4);
    expect(mapOskVerticalCol(6, 5, 3)).toBe(6);
  });
});

describe('detectDisplayScale', () => {
  test('selects handheld on Steam Deck and 720p screens and tv when docked to 1080p/4K', () => {
    expect(detectDisplayScale(1280, 800)).toBe('handheld');
    expect(detectDisplayScale(1280, 720)).toBe('handheld');
    expect(detectDisplayScale(1366, 768)).toBe('handheld');
    expect(detectDisplayScale(1600, 900)).toBe('tv');
    expect(detectDisplayScale(1920, 1080)).toBe('tv');
    expect(detectDisplayScale(3840, 2160)).toBe('tv');
    expect(detectDisplayScale(0, 0)).toBe('tv');
  });
});
