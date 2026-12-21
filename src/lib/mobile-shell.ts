/** Smartphones, including short landscape screens; tablet navigation remains unchanged. */
export const MOBILE_SHELL_QUERY = "(max-width: 767px), (max-width: 1023px) and (max-height: 500px)";

export function restoreNavigationAfterResize(event: Event, trigger?: HTMLElement | null) {
  if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) {
    event.preventDefault();
    return;
  }
  if (window.matchMedia(MOBILE_SHELL_QUERY).matches) {
    if (trigger?.isConnected) {
      event.preventDefault();
      trigger.focus({ preventScroll: true });
    }
    return;
  }
  event.preventDefault();
  const selector = window.matchMedia("(min-width: 1024px)").matches ? ".rail-collapse" : ".dispatch-mobile-menu";
  document.querySelector<HTMLElement>(selector)?.focus();
}

/** A relative viewport change while editing; toolbar changes and pinch zoom are not keyboards. */
export function isKeyboardViewportOccluded(initialHeight: number, visibleHeight: number, scale: number): boolean {
  if (scale !== 1 || initialHeight <= 0 || visibleHeight <= 0) return false;
  return initialHeight - visibleHeight > Math.max(80, Math.min(180, initialHeight * 0.18));
}
