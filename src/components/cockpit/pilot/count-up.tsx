"use client";

import * as React from "react";
import { formatCount } from "@/lib/cockpit/dashboard-cockpit";

/** Count-up ≈ 400 ms ; valeur finale immédiate si prefers-reduced-motion.
 * Le texte accessible est toujours la valeur finale. */
export function CountUp({ value, format = formatCount, duration = 400 }: {
  value: number; format?: (n: number) => string; duration?: number;
}) {
  const [shown, setShown] = React.useState(value);
  const from = React.useRef(0);
  React.useEffect(() => {
    if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = value;
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(origin + (value - origin) * eased);
      if (p < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return <><span aria-hidden="true">{format(Math.round(shown))}</span><span className="sr-only">{format(value)}</span></>;
}
