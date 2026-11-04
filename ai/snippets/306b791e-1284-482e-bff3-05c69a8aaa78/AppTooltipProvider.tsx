import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';
type TooltipSize = 'sm' | 'md' | 'lg';

type ActiveTooltip = {
  target: HTMLElement;
  text: string;
  placement: TooltipPlacement;
  bg: string | null; // null => default (white)
  size: TooltipSize;
  color: string | null;
  /** Wider block with line breaks (from \n in text and/or data-title-multiline). */
  multiline: boolean;
};

const DEFAULT_TEXT_COLOR = '#807F7F';
const VIEWPORT_MARGIN = 8;
const GAP_PX = 10;
const OPEN_DELAY_MS = 400;
/** Above FloatingSelectMenu (10000) so cost badges inside open dropdowns stay readable. */
const TOOLTIP_Z_INDEX = 10100;
const ANCHOR_OVERLAP_TOLERANCE_PX = 4;
const VERTICAL_SLIDE_PX = 8;

function isProbablyCssColor(value: string): boolean {
  const v = value.trim();
  return (
    v.startsWith('#') ||
    v.startsWith('rgb(') ||
    v.startsWith('rgba(') ||
    v.startsWith('hsl(') ||
    v.startsWith('hsla(') ||
    v.startsWith('var(')
  );
}

function resolveTokenOrColor(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  if (isProbablyCssColor(v)) return v;

  // Treat unknown strings as CSS variables first (token names).
  const root = document.documentElement;
  const varName = v.startsWith('--') ? v : `--${v}`;
  const varValue = getComputedStyle(root).getPropertyValue(varName).trim();
  if (varValue) return `var(${varName})`;

  // Fall back to passing through (e.g., 'white', 'black', 'transparent').
  return v;
}

function readAttr(el: HTMLElement, name: string): string | null {
  const v = el.getAttribute(name);
  return v == null ? null : v;
}

function pickPlacement(v: string | null): TooltipPlacement {
  const p = (v ?? '').trim().toLowerCase();
  if (p === 'top' || p === 'bottom' || p === 'left' || p === 'right') return p;
  return 'bottom';
}

function pickSize(v: string | null): TooltipSize {
  const s = (v ?? '').trim().toLowerCase();
  if (s === 'sm' || s === 'md' || s === 'lg') return s;
  return 'md';
}

function getTextFromElement(el: HTMLElement): string {
  const t = readAttr(el, 'data-title') ?? '';
  return t.trim();
}

/** Present and not explicitly disabled (empty string = boolean attribute in HTML). */
function pickMultilineAttr(v: string | null): boolean {
  if (v == null) return false;
  const s = v.trim().toLowerCase();
  if (s === 'false' || s === '0' || s === 'no') return false;
  return true;
}

export function AppTooltipProvider() {
  const [active, setActive] = useState<ActiveTooltip | null>(null);
  const tooltipRef = useRef<HTMLSpanElement | null>(null);
  const [tooltipSizePx, setTooltipSizePx] = useState<{ w: number; h: number } | null>(null);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const pendingTargetRef = useRef<HTMLElement | null>(null);
  const [entered, setEntered] = useState(false);

  const clear = useCallback(() => {
    if (openTimerRef.current != null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    pendingTargetRef.current = null;
    setActive(null);
    setTooltipSizePx(null);
    setAnchorRect(null);
  }, []);

  const computeForTarget = useCallback((target: HTMLElement): ActiveTooltip | null => {
    const text = getTextFromElement(target);
    if (!text) return null;

    const placement = pickPlacement(readAttr(target, 'data-title-position'));
    const size = pickSize(readAttr(target, 'data-title-size'));

    const rawBg = readAttr(target, 'data-title-bg') ?? readAttr(target, 'data-tooltip-bg');
    const bg = rawBg == null ? null : rawBg.trim();

    const rawColor = readAttr(target, 'data-title-color');
    const color = rawColor == null ? null : rawColor.trim();

    const multiline =
      pickMultilineAttr(readAttr(target, 'data-title-multiline')) || text.includes('\n');

    return { target, text, placement, bg, size, color, multiline };
  }, []);

  const updateAnchorRect = useCallback((nextActive: ActiveTooltip | null) => {
    if (!nextActive) {
      setAnchorRect(null);
      return;
    }
    setAnchorRect(nextActive.target.getBoundingClientRect());
  }, []);

  useEffect(() => {
    const onPointerOver = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t) return;
      const el = (t instanceof HTMLElement ? t : null) ?? (t.closest?.('*') as HTMLElement | null);
      const candidate = el?.closest?.('[data-title]') as HTMLElement | null;
      if (!candidate) return;

      // If we're already showing for this target, do nothing.
      if (active?.target === candidate) return;

      // Restart timer for new candidate.
      if (openTimerRef.current != null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      pendingTargetRef.current = candidate;

      openTimerRef.current = window.setTimeout(() => {
        const pending = pendingTargetRef.current;
        if (!pending || pending !== candidate) return;

        const next = computeForTarget(pending);
        if (!next) return;
        setActive(next);
        updateAnchorRect(next);
      }, OPEN_DELAY_MS);
    };

    const onPointerOut = (e: PointerEvent) => {
      const related = e.relatedTarget as Node | null;
      // Leaving the currently active tooltip target.
      if (active) {
        if (related && active.target.contains(related)) return;
        clear();
        return;
      }

      // Leaving a pending target (before the delay fired).
      const pending = pendingTargetRef.current;
      if (pending) {
        if (related && pending.contains(related)) return;
        clear();
      }
    };

    const onScrollOrResize = () => {
      if (!active) return;
      updateAnchorRect(active);
    };

    // Dismiss tooltips on "commit" interactions (click/tap/keyboard),
    // since navigation or DOM changes can prevent pointerout from firing cleanly.
    const onPointerDown = () => {
      clear();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') clear();
    };

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);

    return () => {
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [active, clear, computeForTarget, updateAnchorRect]);

  useLayoutEffect(() => {
    if (!active) return;
    if (!tooltipRef.current) return;
    const rect = tooltipRef.current.getBoundingClientRect();
    if (rect.width && rect.height) {
      setTooltipSizePx({ w: rect.width, h: rect.height });
    }
  }, [active]);

  const placement = active?.placement ?? 'bottom';
  const tipMetrics = tooltipSizePx ?? { w: 0, h: 0 };

  const coords = useMemo(() => {
    if (!active || !anchorRect) return null;

    const cx = anchorRect.left + anchorRect.width / 2;
    const cy = anchorRect.top + anchorRect.height / 2;
    const gapPx = (active.bg ?? '').toLowerCase() === 'none' ? Math.max(0, GAP_PX - 10) : GAP_PX;

    // Clamp to viewport after transform by approximating the bounding box.
    // (Good enough; we measure tooltip size and keep it on-screen.)
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const w = tipMetrics.w;
    const h = tipMetrics.h;

    type AlignX = 'center' | 'left' | 'right';
    type AlignY = 'top' | 'middle' | 'bottom';

    const topLeftFromAnchor = (anchorLeft: number, anchorTop: number, alignX: AlignX, alignY: AlignY) => {
      const x =
        alignX === 'center' ? anchorLeft - w / 2 : alignX === 'right' ? anchorLeft - w : anchorLeft;
      const y =
        alignY === 'middle' ? anchorTop - h / 2 : alignY === 'bottom' ? anchorTop - h : anchorTop;
      return { x, y };
    };

    const anchorFromTopLeft = (x: number, y: number, alignX: AlignX, alignY: AlignY) => {
      const anchorLeft =
        alignX === 'center' ? x + w / 2 : alignX === 'right' ? x + w : x;
      const anchorTop =
        alignY === 'middle' ? y + h / 2 : alignY === 'bottom' ? y + h : y;
      return { anchorLeft, anchorTop };
    };

    const placementCoords = (p: TooltipPlacement) => {
      let left = cx;
      let top = anchorRect.bottom + gapPx;
      let transform = 'translate(-50%, 0)';
      let alignX: AlignX = 'center';
      let alignY: AlignY = 'top';

      if (p === 'top') {
        top = anchorRect.top - gapPx;
        transform = 'translate(-50%, -100%)';
        alignX = 'center';
        alignY = 'bottom';
      } else if (p === 'bottom') {
        top = anchorRect.bottom + gapPx;
        transform = 'translate(-50%, 0)';
        alignX = 'center';
        alignY = 'top';
      } else if (p === 'left') {
        left = anchorRect.left - gapPx;
        top = cy;
        transform = 'translate(-100%, -50%)';
        alignX = 'right';
        alignY = 'middle';
      } else if (p === 'right') {
        left = anchorRect.right + gapPx;
        top = cy;
        transform = 'translate(0, -50%)';
        alignX = 'left';
        alignY = 'middle';
      }

      const { x: approxX, y: approxY } = topLeftFromAnchor(left, top, alignX, alignY);

      const tipRect = {
        left: approxX,
        top: approxY,
        right: approxX + w,
        bottom: approxY + h,
      };

      const overflowX =
        tipRect.left < VIEWPORT_MARGIN || tipRect.right > vw - VIEWPORT_MARGIN;
      const overflowY =
        tipRect.top < VIEWPORT_MARGIN || tipRect.bottom > vh - VIEWPORT_MARGIN;

      const overlapsAnchor =
        tipRect.left < anchorRect.right - ANCHOR_OVERLAP_TOLERANCE_PX &&
        tipRect.right > anchorRect.left + ANCHOR_OVERLAP_TOLERANCE_PX &&
        tipRect.top < anchorRect.bottom - ANCHOR_OVERLAP_TOLERANCE_PX &&
        tipRect.bottom > anchorRect.top + ANCHOR_OVERLAP_TOLERANCE_PX;

      return { left, top, transform, alignX, alignY, approxX, approxY, overflowX, overflowY, overlapsAnchor };
    };

    const flipPlacement = (p: TooltipPlacement): TooltipPlacement => {
      if (p === 'top') return 'bottom';
      if (p === 'bottom') return 'top';
      if (p === 'left') return 'right';
      return 'left';
    };

    // Pick a side: prefer requested, but flip on the primary axis when it won't fit,
    // and also flip if we'd sit on top of the anchor itself.
    let chosen = placement;
    let chosenCoords = placementCoords(chosen);
    if (w > 0 && h > 0) {
      const flippedPlacement = flipPlacement(chosen);
      const flippedCoords = placementCoords(flippedPlacement);

      const primaryOverflow = (p: TooltipPlacement, c: { overflowX: boolean; overflowY: boolean }) => {
        if (p === 'top' || p === 'bottom') return c.overflowY;
        return c.overflowX;
      };

      const chosenPrimaryOverflow = primaryOverflow(chosen, chosenCoords);
      const flippedPrimaryOverflow = primaryOverflow(flippedPlacement, flippedCoords);

      const shouldFlip =
        // If we don't fit on the primary axis (vertical for top/bottom, horizontal for left/right), flip.
        (chosenPrimaryOverflow && !flippedPrimaryOverflow) ||
        // If we overlap the anchor, flipping is preferred if it avoids overlap.
        (chosenCoords.overlapsAnchor && !flippedCoords.overlapsAnchor) ||
        // If both primary overflow, but flip avoids anchor overlap, still flip.
        (chosenPrimaryOverflow && flippedPrimaryOverflow && !flippedCoords.overlapsAnchor && chosenCoords.overlapsAnchor);

      if (shouldFlip) {
        chosen = flippedPlacement;
        chosenCoords = flippedCoords;
      }
    }

    const left = chosenCoords.left;
    const top = chosenCoords.top;
    const transform = chosenCoords.transform;
    const alignX = chosenCoords.alignX;
    const alignY = chosenCoords.alignY;

    // Convert anchor point into top-left approximation for clamping.
    const { x: approxX, y: approxY } = topLeftFromAnchor(left, top, alignX, alignY);

    const clampedX = Math.min(Math.max(approxX, VIEWPORT_MARGIN), vw - VIEWPORT_MARGIN - w);
    const clampedY = Math.min(Math.max(approxY, VIEWPORT_MARGIN), vh - VIEWPORT_MARGIN - h);

    // Convert clamped top-left back to anchor point space.
    const { anchorLeft: nextLeft, anchorTop: nextTop } = anchorFromTopLeft(clampedX, clampedY, alignX, alignY);

    return { left: nextLeft, top: nextTop, transform, placement: chosen };
  }, [active, anchorRect, placement, tipMetrics.h, tipMetrics.w]);

  useEffect(() => {
    if (!active) {
      setEntered(false);
      return;
    }
    setEntered(false);
    const id = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(id);
  }, [active]);

  if (!active || !coords) return null;

  const bgRaw = active.bg;
  const bgIsNone = (bgRaw ?? '').toLowerCase() === 'none';

  const backgroundColor = bgIsNone
    ? 'transparent'
    : bgRaw
      ? resolveTokenOrColor(bgRaw)
      : '#FFFFFF';

  const color = active.color ? resolveTokenOrColor(active.color) : DEFAULT_TEXT_COLOR;

  const fontSize =
    active.size === 'sm' ? 12 : active.size === 'lg' ? 15 : 14;

  const boxShadow = bgIsNone ? 'none' : '0 10px 26px rgba(0,0,0,0.18)';
  const textShadow = bgIsNone ? '0 2px 6px rgba(0,0,0,0.35)' : 'none';

  const isVerticalPlacement = coords.placement === 'top' || coords.placement === 'bottom';
  const slideY = !isVerticalPlacement
    ? 0
    : coords.placement === 'bottom'
      ? (entered ? 0 : -VERTICAL_SLIDE_PX)
      : (entered ? 0 : -VERTICAL_SLIDE_PX);

  const multiline = active.multiline;

  const tooltipEl = (
    <span
      ref={tooltipRef}
      className={
        multiline
          ? 'fixed rounded font-semibold whitespace-pre-line pointer-events-none px-2 py-1.5 text-left'
          : 'fixed rounded font-semibold whitespace-nowrap pointer-events-none px-2 py-1'
      }
      style={{
        zIndex: TOOLTIP_Z_INDEX,
        left: coords.left,
        top: coords.top,
        transform: slideY === 0 ? coords.transform : `${coords.transform} translateY(${slideY}px)`,
        backgroundColor,
        color,
        fontSize,
        boxShadow,
        textShadow,
        opacity: isVerticalPlacement ? (entered ? 1 : 0) : 1,
        transition: isVerticalPlacement ? 'opacity 0.2s ease, transform 0.2s ease' : undefined,
        ...(multiline
          ? {
              maxWidth: 'min(360px, calc(100vw - 16px))',
              wordBreak: 'break-word',
            }
          : {}),
      }}
      aria-hidden
    >
      {active.text}
    </span>
  );

  return createPortal(tooltipEl, document.body);
}

