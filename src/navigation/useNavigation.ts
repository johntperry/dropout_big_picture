import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppSettings,
  CaptionSize,
  DisplayScale,
  GlyphStyle,
  ResolvedDisplayScale,
} from '@/types/catalog';
import type { InputEventPayload } from '@/types/navigation';
import { getInputManager } from './inputManager';

export const SETTINGS_STORAGE_KEY = 'dbp_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  displayScale: 'auto',
  glyphStyle: 'steamdeck',
  autoplayNext: true,
  captionsDefault: true,
  captionSize: 'medium',
  reducedMotion: false,
};

const VALID_DISPLAY_SCALES = new Set<DisplayScale>([
  'auto',
  'handheld',
  'tv',
  'compact',
]);

export function detectDisplayScale(
  width: number,
  height: number,
): ResolvedDisplayScale {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 'tv';
  }
  // Docked 1080p/1440p/4K living-room displays & large desktop windows
  if (width >= 1600 || height >= 960) {
    return 'tv';
  }
  // Steam Deck internal display (1280x800), 720p handhelds, and smaller screens
  return 'handheld';
}

function readViewportScale(): ResolvedDisplayScale {
  if (typeof window === 'undefined') {
    return 'tv';
  }
  return detectDisplayScale(window.innerWidth, window.innerHeight);
}
const VALID_GLYPH_STYLES = new Set<GlyphStyle>([
  'steamdeck',
  'xbox',
  'playstation',
  'keyboard',
]);
const VALID_CAPTION_SIZES = new Set<CaptionSize>([
  'small',
  'medium',
  'large',
  'xlarge',
]);

function readStoredSettings(): AppSettings {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { ...DEFAULT_SETTINGS };
  }

  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_SETTINGS };
    }

    const candidate = parsed as Partial<Record<keyof AppSettings, unknown>>;

    return {
      displayScale:
        typeof candidate.displayScale === 'string' &&
        VALID_DISPLAY_SCALES.has(candidate.displayScale as DisplayScale)
          ? (candidate.displayScale as DisplayScale)
          : DEFAULT_SETTINGS.displayScale,
      glyphStyle:
        typeof candidate.glyphStyle === 'string' &&
        VALID_GLYPH_STYLES.has(candidate.glyphStyle as GlyphStyle)
          ? (candidate.glyphStyle as GlyphStyle)
          : DEFAULT_SETTINGS.glyphStyle,
      autoplayNext:
        typeof candidate.autoplayNext === 'boolean'
          ? candidate.autoplayNext
          : DEFAULT_SETTINGS.autoplayNext,
      captionsDefault:
        typeof candidate.captionsDefault === 'boolean'
          ? candidate.captionsDefault
          : DEFAULT_SETTINGS.captionsDefault,
      captionSize:
        typeof candidate.captionSize === 'string' &&
        VALID_CAPTION_SIZES.has(candidate.captionSize as CaptionSize)
          ? (candidate.captionSize as CaptionSize)
          : DEFAULT_SETTINGS.captionSize,
      reducedMotion:
        typeof candidate.reducedMotion === 'boolean'
          ? candidate.reducedMotion
          : DEFAULT_SETTINGS.reducedMotion,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function useInputActions(
  handler: (event: InputEventPayload) => void,
  enabled = true,
): void {
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const manager = getInputManager();
    return manager.subscribe((event) => {
      handlerRef.current(event);
    });
  }, [enabled]);
}

export interface UseAppSettingsResult {
  settings: AppSettings;
  resolvedDisplayScale: ResolvedDisplayScale;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  resetSettings: () => void;
}

export function useAppSettings(): UseAppSettingsResult {
  const [settings, setSettings] = useState<AppSettings>(() => readStoredSettings());
  const [autoScale, setAutoScale] = useState<ResolvedDisplayScale>(() =>
    readViewportScale(),
  );

  // Dynamically re-detect display scale whenever the window/viewport resizes (e.g. Steam Deck dock/undock)
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const syncAutoScale = () => {
      const next = detectDisplayScale(window.innerWidth, window.innerHeight);
      setAutoScale((prev) => (prev === next ? prev : next));
    };

    syncAutoScale();
    window.addEventListener('resize', syncAutoScale);
    window.addEventListener('orientationchange', syncAutoScale);
    window.visualViewport?.addEventListener('resize', syncAutoScale);

    return () => {
      window.removeEventListener('resize', syncAutoScale);
      window.removeEventListener('orientationchange', syncAutoScale);
      window.visualViewport?.removeEventListener('resize', syncAutoScale);
    };
  }, []);

  const resolvedDisplayScale: ResolvedDisplayScale =
    settings.displayScale === 'auto' ? autoScale : settings.displayScale;

  useEffect(() => {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-scale', resolvedDisplayScale);
      document.documentElement.setAttribute(
        'data-reduced-motion',
        String(settings.reducedMotion),
      );
    }

    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
      } catch {
        // Ignore storage quota or private-mode failures
      }
    }
  }, [resolvedDisplayScale, settings]);

  const updateSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setSettings((prev) => {
        if (prev[key] === value) {
          return prev;
        }
        return { ...prev, [key]: value };
      });
    },
    [],
  );

  const resetSettings = useCallback(() => {
    setSettings({ ...DEFAULT_SETTINGS });
  }, []);

  return {
    settings,
    resolvedDisplayScale,
    updateSetting,
    resetSettings,
  };
}

export interface FocusMemory<T = { row: number; col: number }> {
  save: (key: string, pos: T) => void;
  restore: (key: string, fallback: T) => T;
  clear: (key?: string) => void;
}

export function useFocusMemory<T = { row: number; col: number }>(): FocusMemory<T> {
  const storeRef = useRef<Map<string, T>>(new Map());

  const save = useCallback((key: string, pos: T) => {
    storeRef.current.set(key, pos);
  }, []);

  const restore = useCallback((key: string, fallback: T): T => {
    const saved = storeRef.current.get(key);
    return saved !== undefined ? saved : fallback;
  }, []);

  const clear = useCallback((key?: string) => {
    if (key === undefined) {
      storeRef.current.clear();
    } else {
      storeRef.current.delete(key);
    }
  }, []);

  return useMemo(() => ({ save, restore, clear }), [save, restore, clear]);
}
