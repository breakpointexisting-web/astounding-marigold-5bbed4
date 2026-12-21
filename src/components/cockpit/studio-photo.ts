/** Coordinate the two showroom exposures without retaining the wrong theme on failure. */
export function observeStudioPhoto(node: HTMLElement, root: HTMLElement) {
  const night = () => root.matches(".midnight, .dark");
  let base = night();
  let disposed = false;
  let ready = false;
  let incoming: HTMLImageElement | undefined;
  node.dataset.base = base ? "night" : "day";

  const update = () => {
    const alternate = night() !== base;
    node.toggleAttribute("data-alternate", alternate);
    if (!alternate || ready || incoming) return;
    const image = new Image();
    incoming = image;
    const file = "/cockpit/hero/automotive-" + (base ? "daylight" : "night");
    image.srcset = file + ".webp 1x, " + file + "@2x.webp 2x";
    const failed = () => {
      incoming = undefined;
      if (disposed || night() === base) return;
      // Switch to the selected theme even if its image cannot be decoded. CSS
      // can retry the asset or show the neutral studio instead of the wrong photo.
      base = night();
      node.dataset.base = base ? "night" : "day";
      node.removeAttribute("data-ready");
      node.removeAttribute("data-alternate");
      ready = false;
    };
    try {
      image.decode().then(() => {
        incoming = undefined;
        if (disposed) return;
        ready = true;
        node.setAttribute("data-ready", "");
      }).catch(failed);
    } catch {
      failed();
    }
  };
  const observer = new MutationObserver(update);
  observer.observe(root, { attributes: true, attributeFilter: ["class"] });
  return () => {
    disposed = true;
    observer.disconnect();
    node.removeAttribute("data-ready");
    node.removeAttribute("data-alternate");
    node.removeAttribute("data-base");
  };
}
