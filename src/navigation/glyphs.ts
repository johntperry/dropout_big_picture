import type { GlyphStyle } from '@/types/catalog';
import type { GlyphLabels } from '@/types/navigation';

export const GLYPH_SETS: Record<GlyphStyle, GlyphLabels> = {
  steamdeck: {
    select: 'A',
    back: 'B',
    search: 'X',
    secondary: 'Y',
    tabPrev: 'L1',
    tabNext: 'R1',
    triggerPrev: 'L2',
    triggerNext: 'R2',
    menu: '☰',
    dpad: 'D-Pad',
  },
  xbox: {
    select: 'A',
    back: 'B',
    search: 'X',
    secondary: 'Y',
    tabPrev: 'LB',
    tabNext: 'RB',
    triggerPrev: 'LT',
    triggerNext: 'RT',
    menu: 'Menu',
    dpad: 'D-Pad',
  },
  playstation: {
    select: '✕',
    back: '○',
    search: '□',
    secondary: '△',
    tabPrev: 'L1',
    tabNext: 'R1',
    triggerPrev: 'L2',
    triggerNext: 'R2',
    menu: 'Options',
    dpad: 'D-Pad',
  },
  keyboard: {
    select: 'Enter',
    back: 'Esc',
    search: '/',
    secondary: 'Y',
    tabPrev: '[',
    tabNext: ']',
    triggerPrev: 'J',
    triggerNext: 'L',
    menu: 'M',
    dpad: 'Arrows',
  },
};

export function getGlyphLabels(style: GlyphStyle): GlyphLabels {
  return GLYPH_SETS[style] ?? GLYPH_SETS.steamdeck;
}

const STEAM_DECK_PATTERN = /steam|valve|neptune|\b28de\b/i;
const PLAYSTATION_PATTERN = /playstation|dualsense|dualshock|sony|sixaxis|\bps[345]\b|\b054c\b/i;
const XBOX_PATTERN = /xbox|x-box|microsoft|xinput|\b045e\b/i;

export function detectGamepadGlyphStyle(gamepadId: string): GlyphStyle {
  const normalized = gamepadId.trim();
  if (!normalized) {
    return 'steamdeck';
  }

  if (STEAM_DECK_PATTERN.test(normalized)) {
    return 'steamdeck';
  }

  if (PLAYSTATION_PATTERN.test(normalized)) {
    return 'playstation';
  }

  if (XBOX_PATTERN.test(normalized)) {
    return 'xbox';
  }

  return 'steamdeck';
}
