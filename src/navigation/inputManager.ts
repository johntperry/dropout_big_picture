import type { GlyphStyle } from '@/types/catalog';
import type { InputAction, InputEventPayload, InputSource } from '@/types/navigation';
import { detectGamepadGlyphStyle } from './glyphs';

export type GridDirection = 'up' | 'down' | 'left' | 'right';
export type GridExitEdge = 'left' | 'top' | 'bottom';

export interface GridMoveResult {
  index: number;
  exited?: GridExitEdge;
}

export interface MapKeyOptions {
  isTextInput?: boolean;
}

export type InputEventListener = (event: InputEventPayload) => void;
export type SourceChangeListener = (
  source: InputSource,
  detectedGlyphStyle?: GlyphStyle,
) => void;

export interface InputManagerOptions {
  initialRepeatDelayMs?: number;
  repeatIntervalMs?: number;
  stickDeadzone?: number;
  onSourceChange?: SourceChangeListener;
}

export const DEFAULT_STICK_DEADZONE = 0.48;
export const DEFAULT_INITIAL_REPEAT_DELAY_MS = 340;
export const DEFAULT_REPEAT_INTERVAL_MS = 125;

export const STANDARD_GAMEPAD_BUTTON_MAP: Readonly<Record<number, InputAction>> = {
  0: 'select',
  1: 'back',
  2: 'search',
  3: 'secondary',
  4: 'tabPrev',
  5: 'tabNext',
  6: 'seekBack',
  7: 'seekForward',
  8: 'volumeDown',
  9: 'menu',
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right',
};

const REPEATABLE_GAMEPAD_BUTTONS = new Set<number>([6, 7, 8, 9, 12, 13, 14, 15]);
const ANALOG_TRIGGER_BUTTONS = new Set<number>([6, 7]);

const NON_TEXT_INPUT_TYPES = new Set<string>([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

export function mapKeyToAction(
  key: string,
  options?: MapKeyOptions,
): InputAction | null {
  const isTextInput = Boolean(options?.isTextInput);

  switch (key) {
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    case 'Enter':
      return 'select';
    case 'Escape':
      return 'back';
    default:
      break;
  }

  if (isTextInput) {
    return null;
  }

  switch (key) {
    case 'w':
    case 'W':
      return 'up';
    case 's':
    case 'S':
      return 'down';
    case 'a':
    case 'A':
      return 'left';
    case 'd':
    case 'D':
      return 'right';
    case ' ':
    case 'Spacebar':
      return 'select';
    case 'Backspace':
      return 'back';
    case '/':
      return 'search';
    case 'y':
    case 'Y':
      return 'secondary';
    case '[':
      return 'tabPrev';
    case ']':
      return 'tabNext';
    case 'j':
    case 'J':
      return 'seekBack';
    case 'l':
    case 'L':
      return 'seekForward';
    case '-':
    case '_':
      return 'volumeDown';
    case '=':
    case '+':
      return 'volumeUp';
    case 'm':
    case 'M':
    case 'F1':
      return 'menu';
    case 'k':
    case 'K':
    case 'MediaPlayPause':
      return 'playPause';
    default:
      return null;
  }
}

export function computeStickAction(
  axisX: number,
  axisY: number,
  deadzone = DEFAULT_STICK_DEADZONE,
): InputAction | null {
  if (!Number.isFinite(axisX) || !Number.isFinite(axisY)) {
    return null;
  }

  const threshold = Number.isFinite(deadzone) ? Math.max(0, deadzone) : DEFAULT_STICK_DEADZONE;
  const absX = Math.abs(axisX);
  const absY = Math.abs(axisY);

  if (absX < threshold && absY < threshold) {
    return null;
  }

  if (absX >= absY) {
    return axisX < 0 ? 'left' : 'right';
  }

  return axisY < 0 ? 'up' : 'down';
}

export function clampIndex(index: number, length: number): number {
  if (!Number.isFinite(length) || length <= 0) {
    return 0;
  }

  if (!Number.isFinite(index)) {
    return 0;
  }

  const maxIndex = Math.floor(length) - 1;
  return Math.max(0, Math.min(Math.trunc(index), maxIndex));
}

export function moveGridIndex(
  current: number,
  direction: GridDirection,
  count: number,
  columns: number,
): GridMoveResult {
  if (!Number.isFinite(count) || count <= 0) {
    if (direction === 'left') return { index: 0, exited: 'left' };
    if (direction === 'up') return { index: 0, exited: 'top' };
    if (direction === 'down') return { index: 0, exited: 'bottom' };
    return { index: 0 };
  }

  const total = Math.floor(count);
  const cols = Number.isFinite(columns) ? Math.max(1, Math.floor(columns)) : 1;
  const safeCurrent = clampIndex(current, total);
  const row = Math.floor(safeCurrent / cols);
  const col = safeCurrent % cols;
  const lastRow = Math.floor((total - 1) / cols);

  switch (direction) {
    case 'left': {
      if (col === 0) {
        return { index: safeCurrent, exited: 'left' };
      }
      return { index: safeCurrent - 1 };
    }
    case 'right': {
      if (col < cols - 1 && safeCurrent + 1 < total) {
        return { index: safeCurrent + 1 };
      }
      return { index: safeCurrent };
    }
    case 'up': {
      if (row === 0) {
        return { index: safeCurrent, exited: 'top' };
      }
      return { index: safeCurrent - cols };
    }
    case 'down': {
      if (row >= lastRow) {
        return { index: safeCurrent, exited: 'bottom' };
      }
      return { index: Math.min(safeCurrent + cols, total - 1) };
    }
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }

  if (target.isContentEditable) {
    return true;
  }

  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }

  if (tag === 'INPUT') {
    const inputType = ((target as HTMLInputElement).type || 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }

  return false;
}

interface GamepadTrackState {
  buttons: Map<number, boolean>;
  buttonRepeatAt: Map<number, number>;
  stickAction: InputAction | null;
  stickRepeatAt: number;
}

export class InputManager {
  private readonly listeners = new Set<InputEventListener>();
  private readonly sourceListeners = new Set<SourceChangeListener>();
  private readonly gamepadStates = new Map<number, GamepadTrackState>();

  private readonly initialRepeatDelayMs: number;
  private readonly repeatIntervalMs: number;
  private readonly stickDeadzone: number;

  private rafId: number | null = null;
  private destroyed = false;
  private lastSource: InputSource = 'keyboard';
  private lastGamepadGlyphStyle: GlyphStyle | null = null;
  private pointerHoverActive = false;
  private lastPointerPos: { x: number; y: number } | null = null;

  constructor(options?: InputManagerOptions) {
    this.initialRepeatDelayMs =
      options?.initialRepeatDelayMs ?? DEFAULT_INITIAL_REPEAT_DELAY_MS;
    this.repeatIntervalMs = options?.repeatIntervalMs ?? DEFAULT_REPEAT_INTERVAL_MS;
    this.stickDeadzone = options?.stickDeadzone ?? DEFAULT_STICK_DEADZONE;

    if (options?.onSourceChange) {
      this.sourceListeners.add(options.onSourceChange);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
      window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
      window.addEventListener('gamepadconnected', this.handleGamepadConnected);
      window.addEventListener('gamepaddisconnected', this.handleGamepadDisconnected);
      this.startGamepadPolling();
    }
  }

  subscribe(listener: InputEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeSourceChange(listener: SourceChangeListener): () => void {
    this.sourceListeners.add(listener);
    return () => {
      this.sourceListeners.delete(listener);
    };
  }

  getLastSource(): InputSource {
    return this.lastSource;
  }

  /**
   * Returns true only when the user has actively moved or pressed the pointer
   * since the last keyboard/gamepad navigation action. Prevents synthetic
   * `mouseenter` events under a stationary cursor from hijacking focus while
   * scrolling with a controller or keyboard.
   */
  isPointerHoverActive(): boolean {
    return this.pointerHoverActive;
  }

  getDetectedGlyphStyle(): GlyphStyle | null {
    return this.lastGamepadGlyphStyle;
  }

  emit(action: InputAction, source: InputSource = 'keyboard', repeat = false): void {
    if (this.destroyed) {
      return;
    }

    if (source === 'keyboard' || source === 'gamepad') {
      this.pointerHoverActive = false;
    }

    const payload: InputEventPayload = {
      action,
      source,
      repeat,
      timestamp: Date.now(),
    };

    for (const listener of this.listeners) {
      listener(payload);
    }
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;

    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('pointerdown', this.handlePointerDown);
      window.removeEventListener('pointermove', this.handlePointerMove);
      window.removeEventListener('gamepadconnected', this.handleGamepadConnected);
      window.removeEventListener('gamepaddisconnected', this.handleGamepadDisconnected);
    }

    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.listeners.clear();
    this.sourceListeners.clear();
    this.gamepadStates.clear();

    if (singletonManager === this) {
      singletonManager = null;
    }
  }

  private notifySourceChange(source: InputSource, detectedGlyphStyle?: GlyphStyle): void {
    const glyphChanged =
      source === 'gamepad' &&
      detectedGlyphStyle !== undefined &&
      detectedGlyphStyle !== this.lastGamepadGlyphStyle;

    const sourceChanged = source !== this.lastSource;
    this.lastSource = source;

    if (source === 'gamepad' && detectedGlyphStyle) {
      this.lastGamepadGlyphStyle = detectedGlyphStyle;
    }

    if (sourceChanged || glyphChanged) {
      for (const listener of this.sourceListeners) {
        listener(source, detectedGlyphStyle);
      }
    }
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.destroyed || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }

    const isTextInput = isEditableElement(event.target);
    const action = mapKeyToAction(event.key, { isTextInput });
    if (!action) {
      return;
    }

    if (
      !isTextInput &&
      (event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight' ||
        event.key === 'Enter' ||
        event.key === ' ' ||
        event.key === 'Spacebar' ||
        event.key === 'Backspace')
    ) {
      event.preventDefault();
    }

    this.notifySourceChange('keyboard', 'keyboard');
    this.emit(action, 'keyboard', event.repeat);
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (this.destroyed) {
      return;
    }
    this.pointerHoverActive = true;
    this.lastPointerPos = { x: event.clientX, y: event.clientY };
    this.notifySourceChange('pointer');
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (this.destroyed) {
      return;
    }
    const prev = this.lastPointerPos;
    this.lastPointerPos = { x: event.clientX, y: event.clientY };
    if (prev && Math.hypot(event.clientX - prev.x, event.clientY - prev.y) >= 4) {
      this.pointerHoverActive = true;
      this.notifySourceChange('pointer');
    }
  };

  private readonly handleGamepadConnected = (event: GamepadEvent): void => {
    if (this.destroyed) {
      return;
    }
    const detected = detectGamepadGlyphStyle(event.gamepad.id);
    this.notifySourceChange('gamepad', detected);
  };

  private readonly handleGamepadDisconnected = (event: GamepadEvent): void => {
    this.gamepadStates.delete(event.gamepad.index);
  };

  private startGamepadPolling(): void {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.getGamepads !== 'function' ||
      typeof requestAnimationFrame !== 'function'
    ) {
      return;
    }

    const tick = (): void => {
      if (this.destroyed) {
        return;
      }

      this.pollGamepads(Date.now());
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private pollGamepads(now: number): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return;
    }

    const pads = navigator.getGamepads();
    if (!pads) {
      return;
    }

    for (const pad of pads) {
      if (!pad || !pad.connected) {
        continue;
      }

      let state = this.gamepadStates.get(pad.index);
      if (!state) {
        state = {
          buttons: new Map<number, boolean>(),
          buttonRepeatAt: new Map<number, number>(),
          stickAction: null,
          stickRepeatAt: 0,
        };
        this.gamepadStates.set(pad.index, state);
      }

      let detectedGlyph: GlyphStyle | undefined;
      const emitGamepadAction = (action: InputAction, repeat: boolean): void => {
        if (detectedGlyph === undefined) {
          detectedGlyph = detectGamepadGlyphStyle(pad.id);
        }
        this.notifySourceChange('gamepad', detectedGlyph);
        this.emit(action, 'gamepad', repeat);
      };

      // Standard gamepad buttons
      for (const [indexStr, action] of Object.entries(STANDARD_GAMEPAD_BUTTON_MAP)) {
        const btnIndex = Number(indexStr);
        const btn = pad.buttons[btnIndex];
        const threshold = ANALOG_TRIGGER_BUTTONS.has(btnIndex) ? 0.35 : 0.5;
        const isPressed = Boolean(btn && (btn.pressed || btn.value > threshold));
        const wasPressed = state.buttons.get(btnIndex) ?? false;

        if (isPressed && !wasPressed) {
          state.buttons.set(btnIndex, true);
          if (REPEATABLE_GAMEPAD_BUTTONS.has(btnIndex)) {
            state.buttonRepeatAt.set(btnIndex, now + this.initialRepeatDelayMs);
          }
          emitGamepadAction(action, false);
        } else if (isPressed && wasPressed && REPEATABLE_GAMEPAD_BUTTONS.has(btnIndex)) {
          const nextRepeatAt = state.buttonRepeatAt.get(btnIndex) ?? Infinity;
          if (now >= nextRepeatAt) {
            state.buttonRepeatAt.set(btnIndex, now + this.repeatIntervalMs);
            emitGamepadAction(action, true);
          }
        } else if (!isPressed && wasPressed) {
          state.buttons.set(btnIndex, false);
          state.buttonRepeatAt.delete(btnIndex);
        }
      }

      // Left analog stick (axes 0 and 1)
      const axisX = pad.axes[0] ?? 0;
      const axisY = pad.axes[1] ?? 0;
      const stickAction = computeStickAction(axisX, axisY, this.stickDeadzone);

      if (stickAction === null) {
        state.stickAction = null;
        state.stickRepeatAt = 0;
      } else if (stickAction !== state.stickAction) {
        state.stickAction = stickAction;
        state.stickRepeatAt = now + this.initialRepeatDelayMs;
        emitGamepadAction(stickAction, false);
      } else if (now >= state.stickRepeatAt) {
        state.stickRepeatAt = now + this.repeatIntervalMs;
        emitGamepadAction(stickAction, true);
      }
    }
  }
}

let singletonManager: InputManager | null = null;

export function getInputManager(): InputManager {
  if (!singletonManager) {
    singletonManager = new InputManager();
  }
  return singletonManager;
}
