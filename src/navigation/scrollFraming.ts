/**
 * Shared 10-foot Leanback scroll-framing utilities.
 *
 * Ensures focused elements at the upper/lower (or left/right) limits of every
 * scrollable menu are framed cleanly inside their scroll container—never
 * clipped by focus scale/glow, never colinear with the scrollport edge, never
 * hiding section headings above the top item, and never obscured by the
 * floating controller-hints bar at the bottom.
 */

export interface FramedScrollParams {
  /** Current scroll offset of the container (scrollTop or scrollLeft) */
  currentScroll: number;
  /** Visible span of the container (clientHeight or clientWidth) */
  viewportSize: number;
  /** Total scrollable span of the container (scrollHeight or scrollWidth) */
  contentSize: number;
  /** Layout start edge of the focused element in container content coordinates */
  itemStart: number;
  /** Layout end edge of the focused element in container content coordinates */
  itemEnd: number;
  /** Optional start edge of contextual framing above/before the item (e.g. section heading) */
  contextStart?: number;
  /** Optional end edge of contextual framing below/after the item */
  contextEnd?: number;
  /** Breathing room to keep before the framed start edge */
  startMargin: number;
  /** Breathing room to keep after the framed end edge */
  endMargin: number;
  /** Snap cleanly to 0 when the focused element is at the upper/left limit */
  snapToStart?: boolean;
  /** Snap cleanly to the bottom/right limit when the focused element is at the end */
  snapToEnd?: boolean;
}

/**
 * Pure scroll-target calculation for both vertical and horizontal containers.
 */
export function computeFramedScrollTarget(params: FramedScrollParams): number {
  const {
    currentScroll,
    viewportSize,
    contentSize,
    itemStart,
    itemEnd,
    contextStart,
    contextEnd,
    startMargin,
    endMargin,
    snapToStart = false,
    snapToEnd = false,
  } = params;

  const maxScroll = Math.max(0, contentSize - viewportSize);
  if (maxScroll <= 0 || viewportSize <= 0) {
    return 0;
  }

  const safeStartMargin = Math.max(0, startMargin);
  const safeEndMargin = Math.max(0, endMargin);
  const frameStart =
    contextStart !== undefined ? Math.min(itemStart, contextStart) : itemStart;
  const frameEnd =
    contextEnd !== undefined ? Math.max(itemEnd, contextEnd) : itemEnd;

  // At the upper/left limit, always reset cleanly to 0 so top/left padding
  // and preceding headings/headers are completely visible.
  if (snapToStart) {
    return 0;
  }

  // At the lower/right limit, scroll cleanly to maxScroll (revealing the full
  // bottom/right padding and hint-bar clearance) while never clipping the top
  // of the focused item or its contextual header.
  if (snapToEnd) {
    const maxSafeStart = Math.max(0, frameStart - safeStartMargin);
    return Math.round(Math.max(0, Math.min(maxScroll, maxSafeStart)));
  }

  // Proportionally scale margins if the framed element is nearly as large as
  // (or larger than) the viewport so we never oscillate between edges.
  const frameSize = Math.max(0, frameEnd - frameStart);
  const availableMargin = Math.max(0, viewportSize - frameSize);
  const requestedMargin = safeStartMargin + safeEndMargin;

  let effStartMargin = safeStartMargin;
  let effEndMargin = safeEndMargin;
  if (requestedMargin > availableMargin && requestedMargin > 0) {
    const ratio = availableMargin / requestedMargin;
    effStartMargin = Math.floor(safeStartMargin * ratio);
    effEndMargin = Math.floor(safeEndMargin * ratio);
  }

  const desiredStart = Math.max(0, frameStart - effStartMargin);
  const desiredEnd = Math.max(0, frameEnd + effEndMargin - viewportSize);

  let target = currentScroll;
  if (frameStart - effStartMargin < currentScroll) {
    target = desiredStart;
  } else if (frameEnd + effEndMargin > currentScroll + viewportSize) {
    // Never push the start of the framed block past effStartMargin from the leading edge
    target = Math.min(desiredEnd, desiredStart);
  }

  // Avoid leaving tiny slivers of hidden padding at either limit
  if (target > 0 && target <= Math.min(16, effStartMargin)) {
    target = 0;
  } else if (
    target < maxScroll &&
    maxScroll - target <= 16 &&
    frameStart - effStartMargin >= maxScroll
  ) {
    target = maxScroll;
  }

  return Math.round(Math.max(0, Math.min(maxScroll, target)));
}

export interface ShelfTranslateParams {
  /** Index of focused item in the shelf */
  focusedCol: number;
  /** Total number of items in the shelf */
  itemCount: number;
  /** Focused card's layout left offset relative to the shelf track (0 for col 0) */
  cardLeft: number;
  /** Focused card's layout width */
  cardWidth: number;
  /** Visible width inside the shelf viewport (excluding left/right padding) */
  visibleWidth: number;
  /** Total scroll width of the shelf track */
  trackWidth: number;
  /** Horizontal lead-in breathing room for non-first cards */
  leadIn?: number;
}

/**
 * Pure horizontal translation calculation for focus-driven shelves.
 */
export function computeShelfTranslateX(params: ShelfTranslateParams): number {
  const {
    focusedCol,
    itemCount,
    cardLeft,
    cardWidth,
    visibleWidth,
    trackWidth,
    leadIn = 36,
  } = params;

  const maxScroll = Math.max(0, trackWidth - visibleWidth);
  if (maxScroll <= 0 || itemCount <= 1 || focusedCol <= 0) {
    return 0;
  }

  if (focusedCol >= itemCount - 1) {
    return Math.round(maxScroll);
  }

  const desired = Math.max(0, cardLeft - leadIn);
  // Ensure the right edge of the focused card is also cleanly inside visibleWidth
  const minForRightEdge = Math.max(0, cardLeft + cardWidth - visibleWidth);
  const target = Math.max(desired, minForRightEdge);

  return Math.round(Math.max(0, Math.min(maxScroll, target)));
}

/**
 * Reads `--hint-bar-clearance` from the document root (falling back to 68px).
 */
export function getHintBarClearance(fallback = 68): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallback;
  }
  const raw = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue('--hint-bar-clearance');
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Computes an element's untransformed layout top/bottom in scroll-container
 * content coordinates. Immune to `offsetParent` mismatches and CSS `scale()`.
 */
function measureVerticalBounds(
  container: HTMLElement,
  el: HTMLElement
): { start: number; end: number; size: number } {
  const containerRect = container.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const size = el.offsetHeight > 0 ? el.offsetHeight : elRect.height;
  const center =
    (elRect.top + elRect.bottom) / 2 - containerRect.top + container.scrollTop;
  return {
    start: center - size / 2,
    end: center + size / 2,
    size,
  };
}

/**
 * Computes an element's untransformed layout left/right in scroll-container
 * content coordinates. Immune to `offsetParent` mismatches and CSS `scale()`.
 */
function measureHorizontalBounds(
  container: HTMLElement,
  el: HTMLElement
): { start: number; end: number; size: number } {
  const containerRect = container.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const size = el.offsetWidth > 0 ? el.offsetWidth : elRect.width;
  const center =
    (elRect.left + elRect.right) / 2 - containerRect.left + container.scrollLeft;
  return {
    start: center - size / 2,
    end: center + size / 2,
    size,
  };
}

export interface ScrollVerticalFrameOptions {
  /** Optional contextual element above the item (e.g. section heading) to keep visible */
  contextEl?: HTMLElement | null;
  /** Minimum breathing room above the framed block (auto-scales with focus expansion) */
  startMargin?: number;
  /** Minimum breathing room below the framed block (auto-adds hint bar clearance when enabled) */
  endMargin?: number;
  /** Include `--hint-bar-clearance` in bottom margin (default: true) */
  includeHintClearance?: boolean;
  /** Snap to scrollTop = 0 at the top limit */
  snapToStart?: boolean;
  /** Snap cleanly to bottom limit */
  snapToEnd?: boolean;
  /** Scroll behavior (default: 'smooth') */
  behavior?: ScrollBehavior;
}

/**
 * Smoothly frames an element vertically inside its dedicated scroll container.
 */
export function scrollElementIntoVerticalFrame(
  container: HTMLElement | null,
  el: HTMLElement | null,
  options: ScrollVerticalFrameOptions = {}
): void {
  if (!container || !el) {
    return;
  }

  const {
    contextEl = null,
    startMargin,
    endMargin,
    includeHintClearance = true,
    snapToStart = false,
    snapToEnd = false,
    behavior = 'smooth',
  } = options;

  const item = measureVerticalBounds(container, el);
  const context = contextEl ? measureVerticalBounds(container, contextEl) : null;

  // Account for 10-foot focus scale (up to 1.06 -> 3% each side) + focus ring/shadow
  const focusHeadroom = Math.ceil(item.size * 0.04) + 14;
  const resolvedStartMargin = Math.max(startMargin ?? 32, focusHeadroom);
  const hintClearance = includeHintClearance ? getHintBarClearance() : 0;
  const resolvedEndMargin = Math.max(
    endMargin ?? (includeHintClearance ? hintClearance + 20 : 32),
    hintClearance + focusHeadroom
  );

  const nextTop = computeFramedScrollTarget({
    currentScroll: container.scrollTop,
    viewportSize: container.clientHeight,
    contentSize: container.scrollHeight,
    itemStart: item.start,
    itemEnd: item.end,
    contextStart: context?.start,
    contextEnd: context?.end,
    startMargin: resolvedStartMargin,
    endMargin: resolvedEndMargin,
    snapToStart,
    snapToEnd,
  });

  if (Math.abs(nextTop - container.scrollTop) > 1) {
    container.scrollTo({ top: nextTop, behavior });
  }
}

export interface ScrollHorizontalFrameOptions {
  /** Minimum breathing room left/right of the focused item */
  margin?: number;
  /** Snap to scrollLeft = 0 at the left limit */
  snapToStart?: boolean;
  /** Snap cleanly to maxScrollLeft at the right limit */
  snapToEnd?: boolean;
  /** Scroll behavior (default: 'smooth') */
  behavior?: ScrollBehavior;
}

/**
 * Smoothly frames an element horizontally inside its dedicated scroll container.
 */
export function scrollElementIntoHorizontalFrame(
  container: HTMLElement | null,
  el: HTMLElement | null,
  options: ScrollHorizontalFrameOptions = {}
): void {
  if (!container || !el) {
    return;
  }

  const {
    margin = 32,
    snapToStart = false,
    snapToEnd = false,
    behavior = 'smooth',
  } = options;

  const style = window.getComputedStyle(container);
  const padLeft = Number.parseFloat(style.paddingLeft) || 0;
  const padRight = Number.parseFloat(style.paddingRight) || 0;
  const item = measureHorizontalBounds(container, el);
  const focusHeadroom = Math.ceil(item.size * 0.04) + 12;

  const nextLeft = computeFramedScrollTarget({
    currentScroll: container.scrollLeft,
    viewportSize: container.clientWidth,
    contentSize: container.scrollWidth,
    itemStart: item.start,
    itemEnd: item.end,
    startMargin: Math.max(margin, padLeft, focusHeadroom),
    endMargin: Math.max(margin, padRight, focusHeadroom),
    snapToStart,
    snapToEnd,
  });

  if (Math.abs(nextLeft - container.scrollLeft) > 1) {
    container.scrollTo({ left: nextLeft, behavior });
  }
}
