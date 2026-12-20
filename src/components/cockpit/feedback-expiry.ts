/** One bounded timer for a transient cockpit message. Pauses for pointer, focus and hidden tabs. */
export function feedbackExpiry(duration: number, dismiss: () => void): () => void {
  let remaining = duration;
  let started = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const existing = document.querySelector(".cockpit-feedback-toast");
  let hovered = existing?.matches(":hover") ?? false;
  let focused = !!existing?.contains(document.activeElement);
  let stopped = false;

  function update() {
    if (stopped) return;
    if (document.hidden || hovered || focused) {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
        remaining = Math.max(0, remaining - (Date.now() - started));
      }
    } else if (timer === undefined) {
      started = Date.now();
      timer = setTimeout(() => { stop(); dismiss(); }, remaining);
    }
  }
  function changed(event: Event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const root = target.closest(".cockpit-feedback-toast");
    if (!root) return;
    const related = (event as FocusEvent | PointerEvent).relatedTarget;
    if ((event.type === "pointerout" || event.type === "focusout") && related instanceof Node && root.contains(related)) return;
    if (event.type === "pointerover") hovered = true;
    if (event.type === "pointerout") hovered = false;
    if (event.type === "focusin") focused = true;
    if (event.type === "focusout") focused = false;
    update();
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
    for (const name of ["pointerover", "pointerout", "focusin", "focusout"]) document.removeEventListener(name, changed);
    document.removeEventListener("visibilitychange", update);
  }
  for (const name of ["pointerover", "pointerout", "focusin", "focusout"]) document.addEventListener(name, changed);
  document.addEventListener("visibilitychange", update);
  update();
  return stop;
}
