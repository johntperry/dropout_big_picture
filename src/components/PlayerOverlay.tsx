import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  SkipForward,
  SlidersHorizontal,
  Subtitles,
  Type,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CaptionSize,
  Episode,
  PlaybackSource,
} from '@/types/catalog';
import type {
  LivePlayerState,
  PlayerBridgeCommand,
} from '@/adapters/bridge-types';
import type { GlyphLabels, InputAction, InputSource } from '@/types/navigation';

export interface PlayerOverlayProps {
  source: PlaybackSource;
  settings: AppSettings;
  glyphs: GlyphLabels;
  lastAction?: {
    action: InputAction;
    source?: InputSource;
    repeat?: boolean;
    seq: number;
  } | null;
  onUpdateSetting?: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ) => void;
  onSaveProgress: (episodeId: string, seconds: number) => void;
  onPlayPrevious?: (episode: Episode) => void;
  onPlayNext: (episode: Episode) => void;
  onClose: () => void;
}

type HudFocusArea = 'scrub' | 'controls' | 'settings-menu' | 'upnext';

type ControlId =
  | 'volume'
  | 'seekBack'
  | 'play'
  | 'seekForward'
  | 'nextEpisode'
  | 'captions'
  | 'settings';

const PLAYER_AUDIO_STORAGE_KEY = 'dbp_player_audio_v1';

interface StoredAudioPrefs {
  volume: number;
  muted: boolean;
}

function readStoredAudioPrefs(): StoredAudioPrefs {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { volume: 1, muted: false };
  }
  try {
    const raw = window.localStorage.getItem(PLAYER_AUDIO_STORAGE_KEY);
    if (!raw) return { volume: 1, muted: false };
    const parsed = JSON.parse(raw) as Partial<StoredAudioPrefs>;
    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : 1;
    const muted = typeof parsed.muted === 'boolean' ? parsed.muted : false;
    return { volume, muted };
  } catch {
    return { volume: 1, muted: false };
  }
}

function writeStoredAudioPrefs(prefs: StoredAudioPrefs): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(PLAYER_AUDIO_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

type SettingsMenuItemId =
  | 'quality'
  | 'captions'
  | 'captionSize'
  | 'previewUpNext';

const CAPTION_SIZE_ORDER: CaptionSize[] = ['small', 'medium', 'large', 'xlarge'];
const CAPTION_SIZE_LABELS: Record<CaptionSize, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  xlarge: 'Extra Large',
};

interface SkipFeedbackState {
  side: 'left' | 'right';
  totalSeconds: number;
  seq: number;
}

const WAVE_TAIL_WIDTH = 168;
const WAVE_LENGTH = 56;
const WAVE_AMPLITUDE = 4.6;
const WAVE_SPEED_PX_PER_SEC = 38;
const WAVE_HEIGHT = 28;
const WAVE_CENTER_Y = 14;
const WAVE_STEP_PX = 3;

const SAMPLE_CAPTIONS = [
  "[Sam Reich] I've been here the whole time!",
  '[Audience erupts in laughter and applause]',
  '[Cast member points dramatically at the podium]',
  '[Playful synth sting plays over the studio]',
  '"Wait—are we allowed to check under the buzzer?"',
  '[Brennan sighs deeply, calculating the point spread]',
];

function buildContinuousPlayedPath(
  playedPx: number,
  amp: number,
  phase: number
): string {
  if (playedPx <= 0.5) {
    return '';
  }
  if (amp <= 0.05) {
    return `M 0 ${WAVE_CENTER_Y} L ${playedPx.toFixed(1)} ${WAVE_CENTER_Y}`;
  }

  const waveStart = Math.max(0, playedPx - WAVE_TAIL_WIDTH);
  const parts: string[] = [];

  if (waveStart > 0) {
    parts.push(`M 0 ${WAVE_CENTER_Y}`);
    parts.push(`L ${waveStart.toFixed(1)} ${WAVE_CENTER_Y}`);
  }

  const span = playedPx - waveStart;
  const steps = Math.max(1, Math.ceil(span / WAVE_STEP_PX));

  for (let i = 0; i <= steps; i++) {
    if (i === 0 && waveStart > 0) continue;
    const x = waveStart + (i / steps) * span;
    const t = Math.max(0, Math.min(1, 1 - (playedPx - x) / WAVE_TAIL_WIDTH));
    const env = t * t * (3 - 2 * t);
    const y =
      WAVE_CENTER_Y +
      amp * env * Math.sin((2 * Math.PI * (x - phase)) / WAVE_LENGTH);
    parts.push(`${parts.length === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(2)}`);
  }

  return parts.join(' ');
}

function formatTimecode(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${mins}:${pad(secs)}`;
}

export function PlayerOverlay({
  source,
  settings,
  glyphs,
  lastAction = null,
  onUpdateSetting,
  onSaveProgress,
  onPlayPrevious,
  onPlayNext,
  onClose,
}: PlayerOverlayProps) {
  const rawId = useId();
  const gradId = `dbp-scrub-grad-${rawId.replace(/:/g, '')}`;

  const hasBridge =
    typeof window !== 'undefined' && Boolean(window.dropoutBridge);

  const [liveDuration, setLiveDuration] = useState<number>(0);
  const [liveCaptions, setLiveCaptions] = useState<string[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveBuffering, setLiveBuffering] = useState<boolean>(hasBridge);
  const [liveReady, setLiveReady] = useState<boolean>(false);

  const duration = Math.max(
    60,
    liveDuration > 0 ? liveDuration : source.episode.durationSeconds
  );

  const captionOptions = useMemo(() => {
    const base =
      liveCaptions.length > 0
        ? liveCaptions
        : source.captionsAvailable.length > 0
          ? source.captionsAvailable
          : ['English (CC)', 'English (SDH)'];
    const filtered = base.filter((c) => c.toLowerCase() !== 'off');
    return ['Off', ...filtered];
  }, [liveCaptions, source.captionsAvailable]);

  const qualityOptions = useMemo(() => {
    return source.qualities.length > 0
      ? source.qualities
      : ['Auto (1080p)', '1080p', '720p', '480p'];
  }, [source.qualities]);

  const controlsList = useMemo<ControlId[]>(() => {
    const list: ControlId[] = ['volume', 'seekBack', 'play', 'seekForward'];
    if (source.nextEpisode) {
      list.push('nextEpisode');
    }
    list.push('captions', 'settings');
    return list;
  }, [source.nextEpisode]);

  const settingsMenuItems = useMemo<SettingsMenuItemId[]>(() => {
    const list: SettingsMenuItemId[] = ['quality', 'captions', 'captionSize'];
    if (source.nextEpisode) {
      list.push('previewUpNext');
    }
    return list;
  }, [source.nextEpisode]);

  const [initialAudio] = useState<StoredAudioPrefs>(() => readStoredAudioPrefs());
  const [volume, setVolume] = useState<number>(initialAudio.volume);
  const [muted, setMuted] = useState<boolean>(initialAudio.muted);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(() =>
    Math.min(Math.max(0, source.resumeSeconds), Math.max(0, duration - 10))
  );
  const [captionIdx, setCaptionIdx] = useState(() =>
    settings.captionsDefault && captionOptions.length > 1 ? 1 : 0
  );
  const [qualityIdx, setQualityIdx] = useState(0);
  const [hudVisible, setHudVisible] = useState(true);
  const [focusArea, setFocusArea] = useState<HudFocusArea>('controls');
  const [focusedControlIdx, setFocusedControlIdx] = useState(2);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [settingsMenuIdx, setSettingsMenuIdx] = useState(0);
  const [upNextDismissed, setUpNextDismissed] = useState(false);
  const [skipFeedback, setSkipFeedback] = useState<SkipFeedbackState | null>(null);
  const [isScrubDragging, setIsScrubDragging] = useState(false);
  const [trackWidth, setTrackWidth] = useState(800);

  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lastNonZeroVolumeRef = useRef(initialAudio.volume > 0 ? initialAudio.volume : 0.8);
  const hudVisibleRef = useRef(hudVisible);
  hudVisibleRef.current = hudVisible;
  const volumeTrackRef = useRef<HTMLDivElement | null>(null);
  const isDraggingVolumeRef = useRef(false);
  const isScrubDraggingRef = useRef(false);
  const lastManualSeekAtRef = useRef(0);
  const lastDragBridgeSeekAtRef = useRef(0);

  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;

  const onSaveProgressRef = useRef(onSaveProgress);
  onSaveProgressRef.current = onSaveProgress;

  const onPlayPreviousRef = useRef(onPlayPrevious);
  onPlayPreviousRef.current = onPlayPrevious;

  const onPlayNextRef = useRef(onPlayNext);
  onPlayNextRef.current = onPlayNext;

  const hideTimerRef = useRef<number | null>(null);
  const skipFeedbackTimerRef = useRef<number | null>(null);
  const lastSeqRef = useRef<number>(lastAction?.seq ?? 0);
  const autoAdvanceTriggeredRef = useRef(false);
  const liveInitializedRef = useRef(false);

  const scrubTrackRef = useRef<HTMLDivElement | null>(null);
  const trackWidthRef = useRef(trackWidth);
  trackWidthRef.current = trackWidth;

  const wavePathRef = useRef<SVGPathElement | null>(null);
  const waveGradRef = useRef<SVGLinearGradientElement | null>(null);
  const waveAmpRef = useRef(settings.reducedMotion ? 0 : WAVE_AMPLITUDE);
  const wavePhaseRef = useRef(0);

  const remainingSeconds = Math.max(0, duration - currentTime);
  const showUpNextCard =
    Boolean(source.nextEpisode) && !upNextDismissed && remainingSeconds <= 15;
  const activeCaption = captionOptions[captionIdx] ?? 'Off';
  const activeQuality = qualityOptions[qualityIdx] ?? 'Auto (1080p)';
  const progressPercent = Math.min(100, Math.max(0, (currentTime / duration) * 100));
  const progressPercentRef = useRef(progressPercent);
  progressPercentRef.current = progressPercent;
  const isScrubFocused = focusArea === 'scrub' || isScrubDragging;

  const syncScrubSvg = useCallback((amp: number, phase: number) => {
    const width = Math.max(1, trackWidthRef.current);
    const playedPx = (progressPercentRef.current / 100) * width;
    const gradX1 = playedPx - WAVE_TAIL_WIDTH;
    const gradX2 = Math.max(gradX1 + 1, playedPx);

    waveGradRef.current?.setAttribute('x1', gradX1.toFixed(1));
    waveGradRef.current?.setAttribute('x2', gradX2.toFixed(1));
    wavePathRef.current?.setAttribute(
      'd',
      buildContinuousPlayedPath(playedPx, amp, phase)
    );
  }, []);

  const scheduleHudHide = useCallback(
    (playingNow: boolean, menuOpenNow: boolean, readyNow = true) => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      if (playingNow && !menuOpenNow && readyNow) {
        hideTimerRef.current = window.setTimeout(() => {
          setHudVisible(false);
        }, 3500);
      }
    },
    []
  );

  const wakeHud = useCallback(
    (playingOverride?: boolean, menuOpenOverride?: boolean) => {
      setHudVisible(true);
      scheduleHudHide(
        playingOverride ?? isPlaying,
        (menuOpenOverride ?? settingsMenuOpen) || isScrubDraggingRef.current,
        !hasBridge || liveReady
      );
    },
    [hasBridge, isPlaying, liveReady, settingsMenuOpen, scheduleHudHide]
  );

  // Track scrub bar pixel width cleanly via ResizeObserver
  useEffect(() => {
    const el = scrubTrackRef.current;
    if (!el) return;

    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) {
        trackWidthRef.current = next;
        setTrackWidth(next);
      }
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep continuous SVG played path & yellow-to-pink gradient synced whenever position/width changes
  useEffect(() => {
    syncScrubSvg(
      settings.reducedMotion ? 0 : waveAmpRef.current,
      wavePhaseRef.current
    );
  }, [progressPercent, trackWidth, settings.reducedMotion, syncScrubSvg]);

  // Smooth rAF animation for the single continuous SVG played track (flat -> 168px decaying wiggle tail)
  useEffect(() => {
    if (!hudVisible || settings.reducedMotion) {
      waveAmpRef.current = 0;
      syncScrubSvg(0, wavePhaseRef.current);
      return;
    }

    let rafId: number | null = null;
    let lastTs: number | null = null;
    const targetAmp = isPlaying ? WAVE_AMPLITUDE : 0;

    const tick = (ts: number) => {
      const dt = lastTs === null ? 0 : Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const lerpFactor = 1 - Math.exp(-8 * dt);
      waveAmpRef.current += (targetAmp - waveAmpRef.current) * lerpFactor;

      if (waveAmpRef.current > 0.05) {
        wavePhaseRef.current =
          (wavePhaseRef.current + WAVE_SPEED_PX_PER_SEC * dt) % WAVE_LENGTH;
        syncScrubSvg(waveAmpRef.current, wavePhaseRef.current);
      } else {
        waveAmpRef.current = 0;
        syncScrubSvg(0, wavePhaseRef.current);
      }

      if (isPlaying || waveAmpRef.current > 0.05) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    if (isPlaying || waveAmpRef.current > 0.05) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      syncScrubSvg(0, wavePhaseRef.current);
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [hudVisible, isPlaying, settings.reducedMotion, syncScrubSvg]);

  // Reset state whenever a new episode loads (e.g. via Up Next)
  useEffect(() => {
    const startAt = Math.min(
      Math.max(0, source.resumeSeconds),
      Math.max(0, Math.max(60, source.episode.durationSeconds) - 10)
    );
    setCurrentTime(startAt);
    setIsPlaying(true);
    setUpNextDismissed(false);
    setSettingsMenuOpen(false);
    setSettingsMenuIdx(0);
    setFocusArea('controls');
    setFocusedControlIdx(2);
    setSkipFeedback(null);
    setLiveDuration(0);
    setLiveCaptions([]);
    setLiveError(null);
    setLiveBuffering(hasBridge);
    setLiveReady(false);
    autoAdvanceTriggeredRef.current = false;
    liveInitializedRef.current = false;
    setHudVisible(true);
    scheduleHudHide(true, false, !hasBridge);
  }, [
    hasBridge,
    source.episode.id,
    source.resumeSeconds,
    source.episode.durationSeconds,
    scheduleHudHide,
  ]);

  // Keep HUD visible while paused, dragging scrubber, loading stream, or settings popover is open; auto-hide after 3.5s while playing
  useEffect(() => {
    if (!isPlaying || settingsMenuOpen || isScrubDragging || (hasBridge && !liveReady)) {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      setHudVisible(true);
    } else if (hudVisible) {
      scheduleHudHide(true, false, true);
    }
  }, [hasBridge, isPlaying, isScrubDragging, liveReady, settingsMenuOpen, hudVisible, scheduleHudHide]);

  // Cleanup timers, notify native player closed, and save final progress on unmount or episode switch
  useEffect(() => {
    const episodeId = source.episode.id;
    return () => {
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      if (skipFeedbackTimerRef.current !== null) {
        window.clearTimeout(skipFeedbackTimerRef.current);
      }
      onSaveProgressRef.current(episodeId, Math.floor(currentTimeRef.current));
    };
  }, [source.episode.id]);

  useEffect(() => {
    if (!hasBridge) return;
    return () => {
      void window.dropoutBridge?.player.notifyClosed?.();
    };
  }, [hasBridge]);

  // Subscribe to real Vimeo OTT player telemetry when running inside Electron
  useEffect(() => {
    if (!hasBridge || !window.dropoutBridge?.player.onStateChange) return;
    const unsubscribe = window.dropoutBridge.player.onStateChange(
      (state: LivePlayerState) => {
        if (state.duration > 0) {
          setLiveDuration(state.duration);
        }
        if (state.captionsAvailable.length > 0) {
          setLiveCaptions(state.captionsAvailable);
        }
        setLiveError(state.error);
        setLiveBuffering(state.buffering);

        if (state.ready) {
          setLiveReady(true);
          setIsPlaying(state.isPlaying);
          if (
            !isScrubDraggingRef.current &&
            Date.now() - lastManualSeekAtRef.current > 500
          ) {
            setCurrentTime(state.currentTime);
          }

          if (!liveInitializedRef.current) {
            liveInitializedRef.current = true;
            void window.dropoutBridge?.player.sendCommand({
              type: 'setCaptionSize',
              size: settings.captionSize,
            });
            void window.dropoutBridge?.player.sendCommand({
              type: 'setHudVisible',
              visible: hudVisibleRef.current,
            });
            void window.dropoutBridge?.player.sendCommand({
              type: 'setVolume',
              volume: volumeRef.current,
            });
            void window.dropoutBridge?.player.sendCommand({
              type: 'setMuted',
              muted: mutedRef.current,
            });
            if (source.resumeSeconds > 5 && state.currentTime < 3) {
              void window.dropoutBridge?.player.sendCommand({
                type: 'seekTo',
                seconds: source.resumeSeconds,
              });
            }
            if (settings.captionsDefault && state.captionsAvailable.length > 0) {
              void window.dropoutBridge?.player.sendCommand({
                type: 'setCaptions',
                language: state.captionsAvailable[0],
              });
            }
          }

          if (
            state.ended &&
            source.nextEpisode &&
            settings.autoplayNext &&
            !upNextDismissed &&
            !autoAdvanceTriggeredRef.current
          ) {
            autoAdvanceTriggeredRef.current = true;
            onSaveProgressRef.current(
              source.episode.id,
              Math.floor(state.duration || duration)
            );
            onPlayNextRef.current(source.nextEpisode);
          }
        }
      }
    );
    return unsubscribe;
  }, [
    duration,
    hasBridge,
    settings.autoplayNext,
    settings.captionSize,
    settings.captionsDefault,
    source.episode.id,
    source.nextEpisode,
    source.resumeSeconds,
    upNextDismissed,
  ]);

  // Sync live Vimeo OTT caption size whenever setting changes
  useEffect(() => {
    if (!hasBridge) return;
    void window.dropoutBridge?.player.sendCommand({
      type: 'setCaptionSize',
      size: settings.captionSize,
    });
  }, [hasBridge, settings.captionSize]);

  // Raise or settle live Vimeo OTT captions whenever HUD visibility changes
  useEffect(() => {
    if (!hasBridge) return;
    void window.dropoutBridge?.player.sendCommand({
      type: 'setHudVisible',
      visible: hudVisible,
    });
  }, [hasBridge, hudVisible]);

  // Playback timecode ticker (mock preview only; live Electron mode streams real player time)
  useEffect(() => {
    if (hasBridge || !isPlaying || isScrubDragging) return;
    const intervalId = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = Math.min(duration, prev + 1);
        if (next >= duration) {
          setIsPlaying(false);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [hasBridge, isPlaying, duration]);

  // Save watch progress periodically every 10s while playing
  useEffect(() => {
    if (!isPlaying) return;
    const episodeId = source.episode.id;
    const saveId = window.setInterval(() => {
      onSaveProgressRef.current(episodeId, Math.floor(currentTimeRef.current));
    }, 10000);
    return () => window.clearInterval(saveId);
  }, [isPlaying, source.episode.id]);

  // Auto-advance at end of episode when autoplayNext is enabled
  useEffect(() => {
    if (
      source.nextEpisode &&
      settings.autoplayNext &&
      !upNextDismissed &&
      currentTime >= duration &&
      !autoAdvanceTriggeredRef.current
    ) {
      autoAdvanceTriggeredRef.current = true;
      onSaveProgressRef.current(source.episode.id, duration);
      onPlayNextRef.current(source.nextEpisode);
    }
  }, [
    currentTime,
    duration,
    source.episode.id,
    source.nextEpisode,
    settings.autoplayNext,
    upNextDismissed,
  ]);

  const sendBridgeCommand = useCallback((cmd: PlayerBridgeCommand) => {
    void window.dropoutBridge?.player.sendCommand(cmd);
  }, []);

  const applyVolume = useCallback(
    (nextRaw: number) => {
      const clamped = Math.max(0, Math.min(1, nextRaw));
      const rounded = Math.round(clamped * 100) / 100;
      if (rounded > 0) {
        lastNonZeroVolumeRef.current = rounded;
      }
      setVolume(rounded);
      if (mutedRef.current) {
        setMuted(false);
        sendBridgeCommand({ type: 'setMuted', muted: false });
      }
      sendBridgeCommand({ type: 'setVolume', volume: rounded });
      writeStoredAudioPrefs({ volume: rounded, muted: false });
      wakeHud();
    },
    [sendBridgeCommand, wakeHud]
  );

  const stepVolume = useCallback(
    (delta: number) => {
      const base = mutedRef.current ? 0 : volumeRef.current;
      const next = Math.max(0, Math.min(1, Math.round((base + delta) * 20) / 20));
      applyVolume(next);
    },
    [applyVolume]
  );

  const toggleMute = useCallback(() => {
    const currentlySilent = mutedRef.current || volumeRef.current === 0;
    if (currentlySilent) {
      const restored =
        volumeRef.current > 0 ? volumeRef.current : lastNonZeroVolumeRef.current || 0.8;
      setVolume(restored);
      setMuted(false);
      sendBridgeCommand({ type: 'setVolume', volume: restored });
      sendBridgeCommand({ type: 'setMuted', muted: false });
      writeStoredAudioPrefs({ volume: restored, muted: false });
    } else {
      lastNonZeroVolumeRef.current = volumeRef.current;
      setMuted(true);
      sendBridgeCommand({ type: 'setMuted', muted: true });
      writeStoredAudioPrefs({ volume: volumeRef.current, muted: true });
    }
    wakeHud();
  }, [sendBridgeCommand, wakeHud]);

  const updateVolumeFromClientX = useCallback(
    (clientX: number) => {
      const track = volumeTrackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      applyVolume(ratio);
    },
    [applyVolume]
  );

  const handleVolumePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      isDraggingVolumeRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setFocusArea('controls');
      setFocusedControlIdx(0);
      updateVolumeFromClientX(e.clientX);
    },
    [updateVolumeFromClientX]
  );

  const handleVolumePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingVolumeRef.current) return;
      e.stopPropagation();
      updateVolumeFromClientX(e.clientX);
    },
    [updateVolumeFromClientX]
  );

  const handleVolumePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingVolumeRef.current) return;
      isDraggingVolumeRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    },
    []
  );

  const togglePlayPause = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      sendBridgeCommand({ type: next ? 'play' : 'pause' });
      if (!next) {
        onSaveProgressRef.current(
          source.episode.id,
          Math.floor(currentTimeRef.current)
        );
      }
      wakeHud(next);
      return next;
    });
  }, [sendBridgeCommand, source.episode.id, wakeHud]);

  const seekBy = useCallback(
    (delta: number) => {
      const next = Math.min(duration, Math.max(0, currentTimeRef.current + delta));
      lastManualSeekAtRef.current = Date.now();
      currentTimeRef.current = next;
      setCurrentTime(next);
      if (next < duration - 15) {
        setUpNextDismissed(false);
      }
      sendBridgeCommand({ type: 'seekTo', seconds: next });

      const side: 'left' | 'right' = delta < 0 ? 'left' : 'right';
      const amount = Math.abs(delta);
      setSkipFeedback((prev) => ({
        side,
        totalSeconds: prev && prev.side === side ? prev.totalSeconds + amount : amount,
        seq: (prev?.seq ?? 0) + 1,
      }));
      if (skipFeedbackTimerRef.current !== null) {
        window.clearTimeout(skipFeedbackTimerRef.current);
      }
      skipFeedbackTimerRef.current = window.setTimeout(() => {
        setSkipFeedback(null);
      }, 850);

      wakeHud();
    },
    [duration, sendBridgeCommand, wakeHud]
  );

  const seekTo = useCallback(
    (seconds: number) => {
      const clamped = Math.min(duration, Math.max(0, seconds));
      lastManualSeekAtRef.current = Date.now();
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
      if (clamped >= duration - 15) {
        setUpNextDismissed(false);
      }
      sendBridgeCommand({ type: 'seekTo', seconds: clamped });
      wakeHud();
    },
    [duration, sendBridgeCommand, wakeHud]
  );

  const computeScrubSecondsFromClientX = useCallback(
    (clientX: number): number | null => {
      const track = scrubTrackRef.current;
      if (!track) return null;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return null;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      return Math.round(ratio * duration);
    },
    [duration]
  );

  const handleScrubPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      isScrubDraggingRef.current = true;
      setIsScrubDragging(true);
      setFocusArea('scrub');

      const seconds = computeScrubSecondsFromClientX(e.clientX);
      if (seconds !== null) {
        lastManualSeekAtRef.current = Date.now();
        lastDragBridgeSeekAtRef.current = Date.now();
        currentTimeRef.current = seconds;
        setCurrentTime(seconds);
        if (seconds < duration - 15) {
          setUpNextDismissed(false);
        }
        sendBridgeCommand({ type: 'seekTo', seconds });
      }
      wakeHud();
    },
    [computeScrubSecondsFromClientX, duration, sendBridgeCommand, wakeHud]
  );

  const handleScrubPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isScrubDraggingRef.current) return;
      e.stopPropagation();

      const seconds = computeScrubSecondsFromClientX(e.clientX);
      if (seconds === null) return;

      const now = Date.now();
      lastManualSeekAtRef.current = now;
      currentTimeRef.current = seconds;
      setCurrentTime(seconds);
      if (seconds < duration - 15) {
        setUpNextDismissed(false);
      }

      if (now - lastDragBridgeSeekAtRef.current >= 120) {
        lastDragBridgeSeekAtRef.current = now;
        sendBridgeCommand({ type: 'seekTo', seconds });
      }
    },
    [computeScrubSecondsFromClientX, duration, sendBridgeCommand]
  );

  const finishScrubDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isScrubDraggingRef.current) return;
      e.stopPropagation();
      isScrubDraggingRef.current = false;
      setIsScrubDragging(false);

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      const seconds =
        computeScrubSecondsFromClientX(e.clientX) ?? Math.round(currentTimeRef.current);
      seekTo(seconds);
    },
    [computeScrubSecondsFromClientX, seekTo]
  );

  const cycleCaptions = useCallback(() => {
    setCaptionIdx((prev) => {
      const next = (prev + 1) % captionOptions.length;
      const label = captionOptions[next] ?? 'Off';
      sendBridgeCommand({
        type: 'setCaptions',
        language: label === 'Off' ? null : label,
      });
      return next;
    });
    wakeHud();
  }, [captionOptions, sendBridgeCommand, wakeHud]);

  const cycleQuality = useCallback(() => {
    setQualityIdx((prev) => {
      const next = (prev + 1) % qualityOptions.length;
      const label = qualityOptions[next] ?? 'Auto (1080p)';
      sendBridgeCommand({ type: 'setQuality', quality: label });
      return next;
    });
    wakeHud();
  }, [qualityOptions, sendBridgeCommand, wakeHud]);

  const cycleCaptionSize = useCallback(() => {
    const idx = CAPTION_SIZE_ORDER.indexOf(settings.captionSize);
    const next =
      CAPTION_SIZE_ORDER[(idx + 1) % CAPTION_SIZE_ORDER.length] ?? 'medium';
    onUpdateSetting?.('captionSize', next);
    wakeHud();
  }, [onUpdateSetting, settings.captionSize, wakeHud]);

  const handleExit = useCallback(() => {
    onSaveProgressRef.current(
      source.episode.id,
      Math.floor(currentTimeRef.current)
    );
    onClose();
  }, [onClose, source.episode.id]);

  const handlePlayPreviousNow = useCallback(() => {
    if (source.previousEpisode) {
      onSaveProgressRef.current(
        source.episode.id,
        Math.floor(currentTimeRef.current)
      );
      const handler = onPlayPreviousRef.current ?? onPlayNextRef.current;
      handler(source.previousEpisode);
      return;
    }
    seekTo(0);
  }, [seekTo, source.episode.id, source.previousEpisode]);

  const handlePlayNextNow = useCallback(() => {
    if (!source.nextEpisode) return;
    onSaveProgressRef.current(
      source.episode.id,
      Math.floor(currentTimeRef.current)
    );
    onPlayNextRef.current(source.nextEpisode);
  }, [source.episode.id, source.nextEpisode]);

  const openSettingsMenu = useCallback(() => {
    const gearIdx = controlsList.indexOf('settings');
    if (gearIdx >= 0) {
      setFocusedControlIdx(gearIdx);
    }
    setSettingsMenuOpen(true);
    setSettingsMenuIdx(0);
    setFocusArea('settings-menu');
    wakeHud(undefined, true);
  }, [controlsList, wakeHud]);

  const closeSettingsMenu = useCallback(() => {
    setSettingsMenuOpen(false);
    setFocusArea('controls');
    wakeHud(undefined, false);
  }, [wakeHud]);

  const activateSettingsMenuItem = useCallback(
    (itemId: SettingsMenuItemId) => {
      switch (itemId) {
        case 'quality':
          cycleQuality();
          break;
        case 'captions':
          cycleCaptions();
          break;
        case 'captionSize':
          cycleCaptionSize();
          break;
        case 'previewUpNext':
          setSettingsMenuOpen(false);
          setFocusArea('scrub');
          setUpNextDismissed(false);
          setIsPlaying(true);
          seekTo(Math.max(0, duration - 12));
          break;
      }
    },
    [cycleCaptionSize, cycleCaptions, cycleQuality, duration, seekTo]
  );

  const activateControl = useCallback(
    (id: ControlId) => {
      switch (id) {
        case 'volume':
          toggleMute();
          break;
        case 'seekBack':
          seekBy(-10);
          break;
        case 'play':
          togglePlayPause();
          break;
        case 'seekForward':
          seekBy(10);
          break;
        case 'nextEpisode':
          handlePlayNextNow();
          break;
        case 'captions':
          cycleCaptions();
          break;
        case 'settings':
          if (settingsMenuOpen) {
            closeSettingsMenu();
          } else {
            openSettingsMenu();
          }
          break;
      }
    },
    [
      closeSettingsMenu,
      cycleCaptions,
      handlePlayNextNow,
      openSettingsMenu,
      seekBy,
      settingsMenuOpen,
      toggleMute,
      togglePlayPause,
    ]
  );

  // Route InputManager actions from parent App into PlayerOverlay HUD
  useEffect(() => {
    if (!lastAction || lastAction.seq === lastSeqRef.current) return;
    lastSeqRef.current = lastAction.seq;

    const { action, source: inputSource, repeat } = lastAction;

    // Global player shortcuts work even while settings popover is open
    if (action === 'playPause') {
      togglePlayPause();
      return;
    }
    // Bumpers (L1/R1, LB/RB, [/]) skip between previous/next episodes
    if (action === 'tabPrev') {
      handlePlayPreviousNow();
      return;
    }
    if (action === 'tabNext') {
      handlePlayNextNow();
      return;
    }
    // Triggers (L2/R2, LT/RT, J/L) seek back/forward and continue panning when held
    if (action === 'seekBack') {
      seekBy(repeat ? -5 : -10);
      return;
    }
    if (action === 'seekForward') {
      seekBy(repeat ? 5 : 10);
      return;
    }
    // Back/View (btn 8) & Start/Menu (btn 9 on gamepad) + -/= control volume down/up like VacuumTube
    if (action === 'volumeDown') {
      stepVolume(-0.05);
      return;
    }
    if (action === 'volumeUp' || (action === 'menu' && inputSource === 'gamepad')) {
      stepVolume(0.05);
      return;
    }
    if (action === 'secondary') {
      cycleCaptions();
      return;
    }

    // Popover navigation when Settings menu is open
    if (settingsMenuOpen) {
      switch (action) {
        case 'back':
        case 'menu':
          if (!repeat) closeSettingsMenu();
          break;
        case 'up':
          setSettingsMenuIdx((prev) => Math.max(0, prev - 1));
          wakeHud(undefined, true);
          break;
        case 'down':
          setSettingsMenuIdx((prev) =>
            Math.min(settingsMenuItems.length - 1, prev + 1)
          );
          wakeHud(undefined, true);
          break;
        case 'left':
        case 'right':
        case 'select': {
          const item = settingsMenuItems[settingsMenuIdx];
          if (item) {
            activateSettingsMenuItem(item);
          }
          break;
        }
        default:
          wakeHud(undefined, true);
          break;
      }
      return;
    }

    // Standard Leanback HUD navigation
    switch (action) {
      case 'back':
        if (showUpNextCard && focusArea === 'upnext') {
          setUpNextDismissed(true);
          setFocusArea('scrub');
          wakeHud();
        } else {
          handleExit();
        }
        break;

      case 'menu':
        if (!repeat) openSettingsMenu();
        break;

      case 'up':
        if (!hudVisible) {
          const playIdx = controlsList.indexOf('play');
          setFocusedControlIdx(playIdx >= 0 ? playIdx : 0);
          setFocusArea('controls');
          wakeHud();
        } else if (focusArea === 'controls') {
          if (controlsList[focusedControlIdx] === 'volume') {
            stepVolume(0.1);
          } else {
            setFocusArea('scrub');
            wakeHud();
          }
        } else if (focusArea === 'scrub' && showUpNextCard) {
          setFocusArea('upnext');
          wakeHud();
        } else {
          wakeHud();
        }
        break;

      case 'down':
        if (!hudVisible) {
          const playIdx = controlsList.indexOf('play');
          setFocusedControlIdx(playIdx >= 0 ? playIdx : 0);
          setFocusArea('controls');
          wakeHud();
        } else if (focusArea === 'upnext') {
          setFocusArea('scrub');
          wakeHud();
        } else if (focusArea === 'scrub') {
          const playIdx = controlsList.indexOf('play');
          setFocusedControlIdx(playIdx >= 0 ? playIdx : 0);
          setFocusArea('controls');
          wakeHud();
        } else if (
          focusArea === 'controls' &&
          controlsList[focusedControlIdx] === 'volume'
        ) {
          stepVolume(-0.1);
        } else {
          wakeHud();
        }
        break;

      case 'left':
        if (!hudVisible || focusArea === 'scrub') {
          setFocusArea('scrub');
          seekBy(-10);
        } else if (focusArea === 'upnext') {
          setFocusArea('scrub');
          wakeHud();
        } else if (controlsList[focusedControlIdx] === 'volume') {
          stepVolume(-0.1);
        } else {
          setFocusedControlIdx((prev) => Math.max(0, prev - 1));
          wakeHud();
        }
        break;

      case 'right':
        if (!hudVisible || focusArea === 'scrub') {
          setFocusArea('scrub');
          seekBy(10);
        } else if (focusArea === 'controls') {
          setFocusedControlIdx((prev) =>
            Math.min(controlsList.length - 1, prev + 1)
          );
          wakeHud();
        } else {
          wakeHud();
        }
        break;

      case 'select':
        if (!hudVisible) {
          setFocusArea('scrub');
          togglePlayPause();
        } else if (focusArea === 'scrub') {
          togglePlayPause();
        } else if (focusArea === 'upnext') {
          handlePlayNextNow();
        } else {
          const controlId = controlsList[focusedControlIdx];
          if (controlId) {
            activateControl(controlId);
          }
        }
        break;

      default:
        wakeHud();
        break;
    }
  }, [
    lastAction,
    hudVisible,
    focusArea,
    focusedControlIdx,
    controlsList,
    settingsMenuOpen,
    settingsMenuIdx,
    settingsMenuItems,
    showUpNextCard,
    activateControl,
    activateSettingsMenuItem,
    closeSettingsMenu,
    cycleCaptions,
    handleExit,
    handlePlayNextNow,
    handlePlayPreviousNow,
    openSettingsMenu,
    seekBy,
    stepVolume,
    togglePlayPause,
    wakeHud,
  ]);

  const subtitleText = useMemo(() => {
    if (hasBridge || activeCaption === 'Off') return null;
    const idx = Math.floor(currentTime / 4) % SAMPLE_CAPTIONS.length;
    const line = SAMPLE_CAPTIONS[idx];
    return activeCaption.includes('SDH') ? `♪ ${line}` : line;
  }, [hasBridge, activeCaption, currentTime]);

  const centerControls = useMemo<ControlId[]>(
    () => ['seekBack', 'play', 'seekForward'],
    []
  );

  const rightControls = useMemo<ControlId[]>(
    () =>
      controlsList.filter(
        (c) => c === 'nextEpisode' || c === 'captions' || c === 'settings'
      ),
    [controlsList]
  );

  const getControlLabel = (id: ControlId): string => {
    switch (id) {
      case 'volume':
        return muted || volume === 0
          ? 'Muted · ↑/↓'
          : `Volume ${Math.round(volume * 100)}% · ↑/↓`;
      case 'seekBack':
        return `Back 10s (${glyphs.triggerPrev})`;
      case 'play':
        return isPlaying ? 'Pause' : 'Play';
      case 'seekForward':
        return `Forward 10s (${glyphs.triggerNext})`;
      case 'nextEpisode':
        return `Next Episode (${glyphs.tabNext})`;
      case 'captions':
        return activeCaption === 'Off'
          ? `Captions: Off (${glyphs.secondary})`
          : `Captions: ${activeCaption}`;
      case 'settings':
        return `Settings · ${activeQuality}`;
    }
  };

  const effectiveVolume = muted ? 0 : volume;
  const volumePercent = Math.round(effectiveVolume * 100);
  const isVolumeFocused =
    focusArea === 'controls' && controlsList[focusedControlIdx] === 'volume';

  const renderIconButton = (controlId: ControlId) => {
    const flatIdx = controlsList.indexOf(controlId);
    const isFocused =
      focusArea === 'controls' && focusedControlIdx === flatIdx;
    const isCaptionsOn = controlId === 'captions' && activeCaption !== 'Off';
    const isSettingsActive = controlId === 'settings' && settingsMenuOpen;
    const isFocal = controlId === 'play';
    const label = getControlLabel(controlId);

    return (
      <button
        key={controlId}
        type="button"
        className={`player-icon-btn ${isFocal ? 'player-icon-btn--focal' : ''} ${
          isFocused ? 'is-focused' : ''
        } ${isCaptionsOn || isSettingsActive ? 'is-active' : ''}`}
        data-focused={isFocused}
        aria-label={label}
        aria-expanded={controlId === 'settings' ? settingsMenuOpen : undefined}
        onClick={() => {
          setFocusArea('controls');
          setFocusedControlIdx(flatIdx);
          activateControl(controlId);
        }}
        onMouseEnter={() => {
          if (!settingsMenuOpen) {
            setFocusArea('controls');
            setFocusedControlIdx(flatIdx);
          }
        }}
      >
        <span className="player-icon-label" aria-hidden="true">
          {label}
        </span>

        {controlId === 'seekBack' ? (
          <RotateCcw size={20} aria-hidden="true" />
        ) : null}

        {controlId === 'play' ? (
          isPlaying ? (
            <Pause size={22} fill="currentColor" aria-hidden="true" />
          ) : (
            <Play size={22} fill="currentColor" aria-hidden="true" />
          )
        ) : null}

        {controlId === 'seekForward' ? (
          <RotateCw size={20} aria-hidden="true" />
        ) : null}

        {controlId === 'nextEpisode' ? (
          <SkipForward size={20} aria-hidden="true" />
        ) : null}

        {controlId === 'captions' ? (
          <>
            <Subtitles size={20} aria-hidden="true" />
            {isCaptionsOn ? (
              <span className="player-icon-active-dot" aria-hidden="true" />
            ) : null}
          </>
        ) : null}

        {controlId === 'settings' ? (
          <Settings size={20} aria-hidden="true" />
        ) : null}
      </button>
    );
  };

  return (
    <div
      className={`player-overlay ${hudVisible ? 'is-hud-visible' : 'is-hud-hidden'}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${source.episode.title}`}
      onMouseMove={() => wakeHud()}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (settingsMenuOpen) {
            closeSettingsMenu();
          } else {
            togglePlayPause();
          }
        }
      }}
    >
      {/* Swappable Official Player Surface */}
      <div className="player-surface">
        {hasBridge ? (
          <div
            className="player-embed-slot"
            data-embed-url={source.embedUrl}
            aria-label="Official Dropout Vimeo OTT video surface"
            onClick={() => {
              if (settingsMenuOpen) {
                closeSettingsMenu();
              } else {
                togglePlayPause();
              }
            }}
          >
            <webview
              key={source.episode.id}
              src={source.embedUrl}
              partition="persist:dropout-official"
              className="player-embed-webview"
            />
            {liveError ? (
              <div className="player-live-status player-live-status--error" role="alert">
                {liveError}
              </div>
            ) : !liveReady || liveBuffering ? (
              <div className="player-live-status" role="status">
                Loading stream…
              </div>
            ) : null}
          </div>
        ) : (
          <div
            className={`player-preview-stage ${
              isPlaying && !settings.reducedMotion ? 'is-animating' : ''
            }`}
            onClick={() => {
              if (settingsMenuOpen) {
                closeSettingsMenu();
              } else {
                togglePlayPause();
              }
            }}
          >
            <img
              src={source.series.backdropUrl}
              alt=""
              className="player-preview-backdrop"
            />
            <div className="player-preview-vignette" />
          </div>
        )}
      </div>

      {/* YouTube Mobile-Style Fluid Skip Forward / Backward Side Animation */}
      {skipFeedback ? (
        <div
          key={`${skipFeedback.side}-${skipFeedback.seq}`}
          className={`player-skip-ripple player-skip-ripple--${skipFeedback.side} ${
            settings.reducedMotion ? 'is-reduced-motion' : ''
          }`}
          aria-live="polite"
        >
          <div className="player-skip-ripple-wash" aria-hidden="true" />
          <div className="player-skip-ripple-content">
            <span className="player-skip-amount">
              {skipFeedback.side === 'left' ? '-' : '+'}
              {skipFeedback.totalSeconds}s
            </span>
          </div>
        </div>
      ) : null}

      {/* Live CC Subtitle Preview Line */}
      {subtitleText ? (
        <div
          className={`player-cc-layer ${hudVisible ? 'is-raised' : ''}`}
          aria-live="polite"
        >
          <span
            className="player-cc-text"
            data-caption-size={settings.captionSize}
          >
            {subtitleText}
          </span>
        </div>
      ) : null}

      {/* Up Next Leanback Binge Countdown Card */}
      {showUpNextCard && source.nextEpisode ? (
        <aside
          className={`player-upnext-card ${focusArea === 'upnext' ? 'is-focused' : ''}`}
          aria-label="Up Next"
        >
          <div className="player-upnext-header">
            <span className="player-upnext-eyebrow">
              {settings.autoplayNext
                ? `Up Next in ${Math.max(1, Math.ceil(remainingSeconds))}s`
                : 'Up Next'}
            </span>
            <button
              type="button"
              className="player-upnext-dismiss"
              onClick={() => setUpNextDismissed(true)}
              aria-label="Dismiss Up Next"
            >
              <X size={15} />
            </button>
          </div>

          <div className="player-upnext-body">
            <img
              src={source.nextEpisode.thumbnailUrl}
              alt={source.nextEpisode.title}
              className="player-upnext-thumb"
            />
            <div className="player-upnext-meta">
              <span className="player-upnext-code">
                S{source.nextEpisode.seasonNumber}E{source.nextEpisode.episodeNumber}
              </span>
              <h4 className="player-upnext-title">{source.nextEpisode.title}</h4>
              <p className="player-upnext-series">{source.nextEpisode.seriesTitle}</p>
            </div>
          </div>

          <div className="player-upnext-actions">
            <button
              type="button"
              className="player-upnext-play-btn"
              onClick={handlePlayNextNow}
              onMouseEnter={() => setFocusArea('upnext')}
            >
              <Play size={16} fill="currentColor" aria-hidden="true" />
              <span>Play Now</span>
              <kbd className="tv-glyph tv-glyph--dark">{glyphs.select}</kbd>
            </button>
          </div>
        </aside>
      ) : null}

      {/* Minimalist YouTube Leanback HUD */}
      <div className="player-hud">
        {/* Top Metadata Header */}
        <header className="player-hud-top">
          <div className="player-hud-title-block">
            <button
              type="button"
              className="player-hud-back-btn"
              onClick={handleExit}
              aria-label="Exit player"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <kbd className="tv-glyph">{glyphs.back}</kbd>
            </button>
            <div className="player-hud-meta">
              <span className="player-hud-series">
                {source.series.title} · S{source.episode.seasonNumber}E
                {source.episode.episodeNumber}
              </span>
              <h2 className="player-hud-episode">{source.episode.title}</h2>
            </div>
          </div>

          {!hasBridge ? (
            <span className="player-preview-caption">Preview · Vimeo OTT</span>
          ) : null}
        </header>

        {/* Bottom Scrubber + Dead-Center Transport + Right Utility Controls */}
        <footer className="player-hud-bottom">
          {/* Open, Box-Free Playing Bar with Static Flat Line + Localized 168px Decaying Wiggle Tail */}
          <div
            className={`player-scrub-area ${isScrubFocused ? 'is-focused' : ''} ${
              isScrubDragging ? 'is-dragging' : ''
            }`}
            onMouseEnter={() => {
              if (!settingsMenuOpen) {
                setFocusArea('scrub');
              }
            }}
          >
            <div
              ref={scrubTrackRef}
              className="player-scrub-track-hit"
              role="slider"
              aria-label="Playback position"
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-valuenow={Math.floor(currentTime)}
              tabIndex={0}
              onPointerDown={handleScrubPointerDown}
              onPointerMove={handleScrubPointerMove}
              onPointerUp={finishScrubDrag}
              onPointerCancel={finishScrubDrag}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Unplayed gray rail: begins strictly at playhead so it NEVER shows beneath played/wiggling track */}
              <div
                className="player-scrub-rail"
                style={{ left: `${progressPercent}%` }}
                aria-hidden="true"
              />

              {/* Single continuous zero-seam SVG played path (flat Dropout Yellow -> 168px decaying wiggle lightening in value toward pale yellow) */}
              <svg
                className="player-scrub-svg"
                width={trackWidth}
                height={WAVE_HEIGHT}
                viewBox={`0 0 ${trackWidth} ${WAVE_HEIGHT}`}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    ref={waveGradRef}
                    id={gradId}
                    gradientUnits="userSpaceOnUse"
                    spreadMethod="pad"
                    x1="0"
                    y1="0"
                    x2="168"
                    y2="0"
                  >
                    <stop offset="0%" stopColor="#FEEA3B" />
                    <stop offset="50%" stopColor="#FFF066" />
                    <stop offset="100%" stopColor="#FFF6A8" />
                  </linearGradient>
                </defs>
                <path
                  ref={wavePathRef}
                  d=""
                  fill="none"
                  stroke={`url(#${gradId})`}
                  strokeWidth={isScrubFocused ? 5.5 : 4}
                  strokeLinecap="round"
                />
              </svg>

              {/* Dropout Yellow squircle playhead thumb + floating timecode tooltip */}
              <div
                className="player-scrub-head"
                style={{ left: `${progressPercent}%` }}
              >
                <div className="player-scrub-tooltip" aria-hidden="true">
                  {formatTimecode(currentTime)}
                </div>
                <div className="player-scrub-thumb" />
              </div>
            </div>

            <div className="player-timecode-row">
              <span className="player-timecode">{formatTimecode(currentTime)}</span>
              <span className="player-timecode">
                -{formatTimecode(remainingSeconds)}
              </span>
            </div>
          </div>

          {/* 3-Column Bottom Controls Row: Volume | Dead-Center Transport | Right Utilities */}
          <div
            className="player-controls-row"
            role="toolbar"
            aria-label="Player controls"
          >
            <div
              className={`player-controls-left player-volume-cluster ${
                isVolumeFocused ? 'is-focused' : ''
              } ${effectiveVolume === 0 ? 'is-muted' : ''}`}
              onMouseEnter={() => {
                if (!settingsMenuOpen) {
                  setFocusArea('controls');
                  setFocusedControlIdx(0);
                }
              }}
              onWheel={(e) => {
                e.preventDefault();
                stepVolume(e.deltaY < 0 ? 0.05 : -0.05);
              }}
            >
              <button
                type="button"
                className={`player-icon-btn ${isVolumeFocused ? 'is-focused' : ''}`}
                data-focused={isVolumeFocused}
                aria-label={
                  effectiveVolume === 0
                    ? 'Unmute audio'
                    : `Mute audio (Volume ${volumePercent}%)`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  setFocusArea('controls');
                  setFocusedControlIdx(0);
                  toggleMute();
                }}
              >
                <span className="player-icon-label" aria-hidden="true">
                  {getControlLabel('volume')}
                </span>
                {effectiveVolume === 0 ? (
                  <VolumeX size={20} aria-hidden="true" />
                ) : effectiveVolume < 0.5 ? (
                  <Volume1 size={20} aria-hidden="true" />
                ) : (
                  <Volume2 size={20} aria-hidden="true" />
                )}
              </button>

              <div className="player-volume-slider-wrap">
                <div
                  ref={volumeTrackRef}
                  className="player-volume-track"
                  role="slider"
                  aria-label="Volume"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={volumePercent}
                  tabIndex={0}
                  onPointerDown={handleVolumePointerDown}
                  onPointerMove={handleVolumePointerMove}
                  onPointerUp={handleVolumePointerUp}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="player-volume-rail" aria-hidden="true" />
                  <div
                    className="player-volume-fill"
                    style={{ width: `${volumePercent}%` }}
                    aria-hidden="true"
                  />
                  <div
                    className="player-volume-thumb"
                    style={{ left: `${volumePercent}%` }}
                    aria-hidden="true"
                  />
                </div>
                <span className="player-volume-readout" aria-hidden="true">
                  {effectiveVolume === 0 ? 'Muted' : `${volumePercent}%`}
                </span>
              </div>
            </div>

            <div className="player-controls-center">
              {centerControls.map(renderIconButton)}
            </div>

            <div className="player-controls-right">
              {/* Compact In-Player Settings Popover anchored above Gear icon */}
              {settingsMenuOpen ? (
                <div
                  className="player-settings-popover"
                  role="menu"
                  aria-label="Playback settings"
                >
                  <div className="player-settings-popover-header">
                    <span>Playback Settings</span>
                    <button
                      type="button"
                      className="player-settings-popover-close"
                      onClick={closeSettingsMenu}
                      aria-label="Close playback settings"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <div className="player-settings-popover-list">
                    {settingsMenuItems.map((itemId, idx) => {
                      const isFocused =
                        focusArea === 'settings-menu' && settingsMenuIdx === idx;
                      return (
                        <button
                          key={itemId}
                          type="button"
                          role="menuitem"
                          className={`player-settings-item ${
                            isFocused ? 'is-focused' : ''
                          }`}
                          data-focused={isFocused}
                          onClick={() => activateSettingsMenuItem(itemId)}
                          onMouseEnter={() => {
                            setFocusArea('settings-menu');
                            setSettingsMenuIdx(idx);
                          }}
                        >
                          <span className="player-settings-item-left">
                            {itemId === 'quality' ? (
                              <SlidersHorizontal size={16} aria-hidden="true" />
                            ) : itemId === 'captions' ? (
                              <Subtitles size={16} aria-hidden="true" />
                            ) : itemId === 'captionSize' ? (
                              <Type size={16} aria-hidden="true" />
                            ) : (
                              <FastForward size={16} aria-hidden="true" />
                            )}
                            <span className="player-settings-item-label">
                              {itemId === 'quality'
                                ? 'Quality'
                                : itemId === 'captions'
                                  ? 'Captions'
                                  : itemId === 'captionSize'
                                    ? 'Caption Size'
                                    : 'Up Next Preview'}
                            </span>
                          </span>

                          <span className="player-settings-item-right">
                            <span className="player-settings-item-value">
                              {itemId === 'quality'
                                ? activeQuality
                                : itemId === 'captions'
                                  ? activeCaption
                                  : itemId === 'captionSize'
                                    ? CAPTION_SIZE_LABELS[settings.captionSize]
                                    : 'Jump'}
                            </span>
                            <ChevronRight size={14} aria-hidden="true" />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="player-settings-popover-footer">
                    <span>
                      <kbd className="tv-glyph">{glyphs.select}</kbd> Change
                    </span>
                    <span>
                      <kbd className="tv-glyph">{glyphs.back}</kbd> Close
                    </span>
                  </div>
                </div>
              ) : null}

              {rightControls.map(renderIconButton)}
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
