/** Smartphones, including short landscape screens; tablet navigation remains unchanged. */
export const MOBILE_SHELL_QUERY = "(max-width: 767px), (max-width: 1023px) and (max-height: 500px)";

export function restoreNavigationAfterResize(event: Event) {
  if (window.matchMedia(MOBILE_SHELL_QUERY).matches) return;
  event.preventDefault();
  const selector = window.matchMedia("(min-width: 1024px)").matches ? ".rail-collapse" : ".dispatch-mobile-menu";
  document.querySelector<HTMLElement>(selector)?.focus();
}
