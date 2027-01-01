import { useLayoutEffect, useRef, type RefObject } from "react";
import { animateInstrument, kpiEase } from "./pilot/instrument-motion";

const FINANCE_MOTION = { spark: 620, cumulative: 820, daily: 480, replace: 220, comparison: 190 };
export type ChartPresentation = { scope: string; period: string } | null;
type Mode = "spark" | "cumulative" | "daily";

export function chartClipBounds(width: number, height: number, progress: number, reverse: boolean, baseline?: number) {
  if (baseline !== undefined) {
    return { x: 0, y: baseline * (1 - progress), width, height: height * progress };
  }
  return { x: reverse ? width * (1 - progress) : 0, y: 0, width: width * progress, height };
}

/** Animate only the current geometry. No old paths, values or axes survive a replacement. */
export function useChartMotion({
  mode, scope, period, series, compare = true, presentation,
}: {
  mode: Mode; scope: string; period: string; series: string | null; compare?: boolean;
  presentation?: RefObject<ChartPresentation>;
}) {
  const nodeRef = useRef<HTMLDivElement>(null);
  const local = useRef<ChartPresentation>(null);
  const history = presentation ?? local;
  const previous = useRef<{ mode: Mode; series: string; compare: boolean } | null>(null);
  const finish = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (!node || series === null) return;
    const seen = history.current;
    const last = previous.current;
    const first = !seen;
    const sameScope = !seen || seen.scope === scope;
    const samePeriod = seen?.period === period;
    const reveal = sameScope && (first || (samePeriod && mode === "daily" && last?.mode === "cumulative"));
    const compareChanged = last && last.compare !== compare;
    if (last && sameScope && samePeriod && last.mode === mode && last.series === series && !compareChanged) return;
    const clip = node.querySelector<SVGRectElement>("[data-chart-clip]");
    const width = Number(clip?.dataset.width);
    const height = Number(clip?.dataset.height);
    const baseline = Number(clip?.dataset.baseline);
    const rtl = clip?.dataset.reverse === "true";

    let observer: IntersectionObserver | undefined;
    let cancel: (() => void) | undefined;
    let active = true;
    let progressed = false;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const markSeen = () => {
      history.current = { scope, period };
      previous.current = { mode, series, compare };
    };
    function drawClip(fraction: number) {
      if (!clip) return;
      const bounds = chartClipBounds(width, height, fraction, rtl, mode === "daily" ? baseline : undefined);
      for (const [key, value] of Object.entries(bounds)) clip.setAttribute(key, String(value));
      node?.style.setProperty("--chart-marker-opacity", String(Math.max(0, (fraction - .85) / .15)));
    }
    function stopWaiting() {
      observer?.disconnect();
      observer = undefined;
      preference.removeEventListener("change", onPreferenceChange);
      document.removeEventListener("visibilitychange", onVisibility);
    }
    function clear() {
      stopWaiting();
      cancel?.();
      node?.style.removeProperty("opacity");
      drawClip(1);
      node?.style.removeProperty("--chart-marker-opacity");
      node?.removeAttribute("data-chart-animating");
    }
    const settle = () => { if (active) { markSeen(); active = false; clear(); } };
    function onPreferenceChange() { if (preference.matches) settle(); }
    function onVisibility() { if (document.hidden) settle(); }
    finish.current = settle;
    function play() {
      if (!active) return;
      // animateInstrument owns visibility and reduced motion during playback.
      stopWaiting();
      if (preference.matches || document.hidden || !sameScope) { settle(); return; }
      node?.setAttribute("data-chart-animating", reveal ? "reveal" : "replace");
      const duration = reveal ? FINANCE_MOTION[mode] : compareChanged ? FINANCE_MOTION.comparison : FINANCE_MOTION.replace;
      cancel = animateInstrument(duration, 0, fraction => {
        if (fraction === 1) { settle(); return; }
        progressed ||= fraction > 0;
        if (reveal) drawClip(fraction);
        else node?.style.setProperty("opacity", String(.68 + .32 * fraction));
      }, mode === "spark" ? kpiEase : undefined);
    }
    if (preference.matches || document.hidden || !sameScope) settle();
    else if (first && mode !== "spark" && typeof IntersectionObserver !== "undefined") {
      // Leave server geometry visible until the observer delivers its first entry.
      try {
        observer = new IntersectionObserver(entries => {
          // A quick scroll can batch both the entry and exit in one delivery.
          if (!observer || !active) return;
          if ((entries.at(-1)?.intersectionRatio ?? 0) >= .25) play();
          else drawClip(0);
        }, { threshold: [0, .25] });
        observer.observe(node.querySelector(".finance-chart") ?? node);
        preference.addEventListener("change", onPreferenceChange);
        document.addEventListener("visibilitychange", onVisibility);
      } catch { settle(); }
    } else if (first && mode !== "spark") settle();
    else play();

    return () => {
      // A Strict Mode effect rehearsal never advances an animation frame.
      if (active && progressed) markSeen();
      active = false;
      clear();
      finish.current = () => {};
    };
  }, [mode, scope, period, series, compare, history]);

  return [nodeRef, () => finish.current()] as const;
}
