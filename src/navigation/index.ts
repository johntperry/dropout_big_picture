export {
  GLYPH_SETS,
  getGlyphLabels,
  detectGamepadGlyphStyle,
} from './glyphs';

export {
  DEFAULT_STICK_DEADZONE,
  DEFAULT_INITIAL_REPEAT_DELAY_MS,
  DEFAULT_REPEAT_INTERVAL_MS,
  STANDARD_GAMEPAD_BUTTON_MAP,
  mapKeyToAction,
  computeStickAction,
  clampIndex,
  moveGridIndex,
  InputManager,
  getInputManager,
} from './inputManager';

export type {
  GridDirection,
  GridExitEdge,
  GridMoveResult,
  MapKeyOptions,
  InputEventListener,
  SourceChangeListener,
  InputManagerOptions,
} from './inputManager';

export {
  SETTINGS_STORAGE_KEY,
  DEFAULT_SETTINGS,
  detectDisplayScale,
  useInputActions,
  useAppSettings,
  useFocusMemory,
} from './useNavigation';

export type { UseAppSettingsResult, FocusMemory } from './useNavigation';

export {
  computeFramedScrollTarget,
  computeShelfTranslateX,
  getHintBarClearance,
  scrollElementIntoVerticalFrame,
  scrollElementIntoHorizontalFrame,
} from './scrollFraming';

export type {
  FramedScrollParams,
  ShelfTranslateParams,
  ScrollVerticalFrameOptions,
  ScrollHorizontalFrameOptions,
} from './scrollFraming';
