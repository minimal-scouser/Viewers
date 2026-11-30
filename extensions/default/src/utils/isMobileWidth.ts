/** Phone-width breakpoint: below 768px the viewer uses the mobile layout. */
export const MOBILE_MAX_WIDTH = 767;

/** True when the window is currently phone width (< 768px). */
export function isMobileWidth(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia &&
    window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`).matches
  );
}
