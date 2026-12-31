import { useLayoutEffect, useRef } from "react";

export const KPI_MOTION = {
  gaugeEntry: 800,
  gaugeUpdate: 450,
  fleetEntry: 540,
  fleetDelay: 65,
  fleetUpdate: 450,
} as const;

export const interpolate = (from: readonly number[], to: readonly number[], fraction: number) =>
  fraction === 1 ? [...to] : to.map((value, index) => from[index] + (value - from[index]) * fraction);

// cubic-bezier(.23, 1, .32, 1), expressed as a function of elapsed time.
export function kpiEase(progress: number) {
  const x = Math.max(0, Math.min(1, progress));
  let low = 0, high = 1;
  for (let i = 0; i < 20; i++) {
    const t = (low + high) / 2;
    const inverse = 1 - t;
    const curveX = 3 * inverse * inverse * t * .23 + 3 * inverse * t * t * .32 + t * t * t;
    if (curveX < x) low = t;
    else high = t;
  }
  if (x === 0 || x === 1) return x;
  const t = (low + high) / 2;
  return 1 - (1 - t) ** 3;
}

export function animateInstrument(duration: number, delay: number, draw: (fraction: number) => void,
  ease: (fraction: number) => number = fraction => 1 - (1 - fraction) ** 3) {
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (preference.matches || document.hidden) {
    draw(1);
    return;
  }

  const start = performance.now() + delay;
  let frame = 0;
  function cancel() {
    cancelAnimationFrame(frame);
    preference.removeEventListener("change", onVisibility);
    document.removeEventListener("visibilitychange", onVisibility);
  }
  function onVisibility() {
    if (preference.matches || document.hidden) {
      cancel();
      draw(1);
    }
  }
  function tick(now: number) {
    const fraction = Math.max(0, Math.min(1, (now - start) / duration));
    draw(ease(fraction));
    if (fraction === 1) cancel();
    else frame = requestAnimationFrame(tick);
  }

  draw(0);
  preference.addEventListener("change", onVisibility);
  document.addEventListener("visibilitychange", onVisibility);
  frame = requestAnimationFrame(tick);
  return cancel;
}

type InstrumentConfig<T extends Element> = {
  entry: number;
  delay?: number;
  update: number;
  empty?: (position: number[]) => boolean;
  origin: (target: number[]) => number[];
  paint: (element: T, position: number[], reveal: number) => void;
};

/** Keep animation state local to the mounted instrument and off the React render path. */
export function useInstrumentMotion<T extends Element>(
  targetKey: string | null, context: string, config: InstrumentConfig<T>,
) {
  const element = useRef<T>(null);
  const last = useRef<{ context: string; position: number[] | null; reveal: number; targetKey?: string; entering?: boolean } | null>(null);

  useLayoutEffect(() => {
    const node = element.current;
    const previous = last.current;
    if (!node || targetKey === null) {
      last.current = { context, position: null, reveal: previous?.position ? 1 : previous?.reveal ?? 0 };
      return;
    }

    const key = targetKey;
    const target = key.split(",").map(Number);
    const sameContext = previous?.context === context;
    const first = !previous || (sameContext && (previous.reveal === 0 && previous.position === null ||
      previous.position !== null && config.empty?.(previous.position)));
    const entering = (first && !target.every(value => value === 0)) ||
      (sameContext && previous.entering && previous.targetKey === key && previous.reveal === 0);
    // After an invalid snapshot or a context switch, show new data directly.
    const from = entering ? config.origin(target) : sameContext ? previous.position : null;
    const startReveal = entering ? 0 : sameContext ? previous.reveal : 1;
    const instrument = node;
    function paint(position: number[], reveal: number) {
      last.current = { context, position, reveal, targetKey: key, entering };
      config.paint(instrument, position, reveal);
    }
    if (config.empty?.(target) || !from || (startReveal === 1 && target.every((value, i) => from[i] === value))) {
      paint(target, 1);
      return;
    }

    return animateInstrument(entering ? config.entry : config.update, entering ? config.delay ?? 0 : 0, fraction => {
      paint(interpolate(from, target, fraction), startReveal + (1 - startReveal) * fraction);
    });
  }, [targetKey, context, config]);

  return element;
}
