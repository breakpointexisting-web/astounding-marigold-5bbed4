import { afterEach, expect, it, vi } from "vitest";
import { animateInstrument, interpolate, kpiEase, KPI_MOTION } from "@/components/cockpit/pilot/instrument-motion";

function clock(reduced = false) {
  const preference = Object.assign(new EventTarget(), { matches: reduced });
  const page = Object.assign(new EventTarget(), { hidden: false });
  const pending = new Map<number, FrameRequestCallback>();
  let id = 0, time = 0;
  vi.stubGlobal("window", { matchMedia: () => preference });
  vi.stubGlobal("document", page);
  vi.stubGlobal("performance", { now: () => time });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    pending.set(++id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (frame: number) => pending.delete(frame));
  return { preference, page, pending, step(ms: number) {
    time += ms;
    const frames = [...pending.values()];
    pending.clear();
    frames.forEach(fn => fn(time));
  } };
}
afterEach(() => vi.unstubAllGlobals());

it("moves from zero to the exact final endpoint and stops scheduling", () => {
  const c = clock();
  const draw = vi.fn();
  animateInstrument(KPI_MOTION.gaugeEntry, 0, p => draw(interpolate([0], [100], p)[0]));
  expect(draw).toHaveBeenLastCalledWith(0);
  c.step(400);
  expect(draw.mock.lastCall?.[0]).toBeGreaterThan(0);
  expect(draw.mock.lastCall?.[0]).toBeLessThan(100);
  c.step(400);
  expect(draw).toHaveBeenLastCalledWith(100);
  expect(c.pending.size).toBe(0);
});

it("cancels an increase and starts a decrease at the current position", () => {
  const c = clock();
  let position = 23;
  const cancel = animateInstrument(450, 0, p => { position = interpolate([23], [71], p)[0]; });
  c.step(150);
  cancel?.();
  const origin = position;
  animateInstrument(450, 0, p => { position = interpolate([origin], [0], p)[0]; });
  expect(position).toBe(origin);
  c.step(250);
  expect(position).toBeLessThan(origin);
  expect(position).toBeGreaterThan(0);
  c.step(200);
  expect(position).toBe(0);
  expect(c.pending.size).toBe(0);
});

it.each(["preference", "background"] as const)("settles immediately on %s changes", reason => {
  const c = clock();
  const draw = vi.fn();
  animateInstrument(540, 65, draw);
  c.step(80);
  if (reason === "preference") {
    c.preference.matches = true;
    c.preference.dispatchEvent(new Event("change"));
  } else {
    c.page.hidden = true;
    c.page.dispatchEvent(new Event("visibilitychange"));
  }
  expect(draw).toHaveBeenLastCalledWith(1);
  expect(c.pending.size).toBe(0);
});

it("starts at the final state for reduced motion and preserves coordinated segment totals", () => {
  const c = clock(true);
  const draw = vi.fn();
  animateInstrument(540, 65, draw);
  expect(draw.mock.calls).toEqual([[1]]);
  expect(c.pending.size).toBe(0);
  for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    const values = interpolate([0.75, 0.25, 0], [0.5, 0, 0.5], p);
    expect(values.every(value => value >= 0)).toBe(true);
    expect(values.reduce((sum, value) => sum + value)).toBeCloseTo(1);
  }
});


it("uses the requested easing without changing the final value", () => {
  const c = clock();
  const draw = vi.fn();
  animateInstrument(680, 0, draw, kpiEase);
  expect(draw).toHaveBeenLastCalledWith(0);
  c.step(340);
  expect(draw.mock.lastCall?.[0]).toBeGreaterThan(.8);
  expect(draw.mock.lastCall?.[0]).toBeLessThan(1);
  c.step(340);
  expect(draw).toHaveBeenLastCalledWith(1);
  expect(c.pending.size).toBe(0);
});

it("shows the final number immediately with reduced motion", () => {
  const c = clock(true);
  const draw = vi.fn();
  animateInstrument(680, 0, draw, kpiEase);
  expect(draw.mock.calls).toEqual([[1]]);
  expect(c.pending.size).toBe(0);
});
