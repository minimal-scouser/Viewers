import { useEffect, useState } from 'react';

const LONG_PRESS_MS = 450;
/** A finger that moves further than this is scrolling or dragging, not pressing. */
const MOVE_TOLERANCE_PX = 10;
/** How long the label stays up after the finger lifts. */
const LINGER_MS = 1200;

export type LongPressTooltip = {
  label: string;
  /** Centre of the pressed button, in viewport pixels. */
  x: number;
  top: number;
  bottom: number;
};

const getLabel = (button: HTMLElement) =>
  button.getAttribute('aria-label') || button.getAttribute('title') || button.textContent?.trim();

/**
 * Touch screens have no hover, so tool buttons' tooltips never show there.
 * This shows a button's label when it is held down, for any button inside an
 * element marked `data-long-press-tooltips`. A long press only shows the
 * label: the click that would follow it is swallowed, so the tool isn't
 * activated by accident.
 */
function useLongPressTooltip() {
  const [tooltip, setTooltip] = useState<LongPressTooltip | null>(null);

  useEffect(() => {
    let pressTimer: number | undefined;
    let hideTimer: number | undefined;
    let start: { x: number; y: number; pointerId: number } | null = null;
    let didLongPress = false;

    const cancelPress = () => {
      window.clearTimeout(pressTimer);
      pressTimer = undefined;
      start = null;
    };

    const swallowNextClick = () => {
      const onClick = (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
      };
      document.addEventListener('click', onClick, { capture: true, once: true });
      // If no click follows (e.g. the finger slid off), drop the listener.
      window.setTimeout(() => document.removeEventListener('click', onClick, true), 400);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        return; // Desktop pointers get the normal hover tooltips.
      }
      const button = (event.target as HTMLElement)?.closest?.(
        '[data-long-press-tooltips] button'
      ) as HTMLElement | null;
      const label = button && getLabel(button);
      if (!button || !label) {
        return;
      }
      cancelPress();
      didLongPress = false;
      start = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
      pressTimer = window.setTimeout(() => {
        didLongPress = true;
        const rect = button.getBoundingClientRect();
        window.clearTimeout(hideTimer);
        setTooltip({ label, x: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom });
        navigator.vibrate?.(10);
      }, LONG_PRESS_MS);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!start || event.pointerId !== start.pointerId || didLongPress) {
        return;
      }
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE_PX) {
        cancelPress();
      }
    };

    const onPointerEnd = (event: PointerEvent) => {
      if (start && event.pointerId !== start.pointerId) {
        return;
      }
      cancelPress();
      if (didLongPress) {
        didLongPress = false;
        if (event.type === 'pointerup') {
          swallowNextClick();
        }
        hideTimer = window.setTimeout(() => setTooltip(null), LINGER_MS);
      }
    };

    // Stop the browser's own long-press menu / text callout on these buttons.
    const onContextMenu = (event: Event) => {
      if ((event.target as HTMLElement)?.closest?.('[data-long-press-tooltips]')) {
        event.preventDefault();
      }
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerup', onPointerEnd, true);
    document.addEventListener('pointercancel', onPointerEnd, true);
    document.addEventListener('contextmenu', onContextMenu, true);
    return () => {
      cancelPress();
      window.clearTimeout(hideTimer);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerup', onPointerEnd, true);
      document.removeEventListener('pointercancel', onPointerEnd, true);
      document.removeEventListener('contextmenu', onContextMenu, true);
    };
  }, []);

  return tooltip;
}

export default useLongPressTooltip;
