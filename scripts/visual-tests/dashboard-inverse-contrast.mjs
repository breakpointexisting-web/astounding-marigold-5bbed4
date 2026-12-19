// Use a seeded administrator session already open in the shared Preview at /.
// Run: node scripts/visual-tests/dashboard-inverse-contrast.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const browser = (...args) => execFileSync("coderabbit-agent-browser", args, { encoding: "utf8" });
const evaluate = (code) => JSON.parse(browser("eval", code));
const isDark = () => evaluate('document.documentElement.matches(".midnight, .dark")');

function readings() {
  const selectors = {
    severity: ".attention-brief[data-attention=critical] .attention-label",
    delay: ".attention-brief[data-attention=critical] .attention-meta > span:not(.attention-label)",
    vehicle: ".attention-vehicle bdi",
    fleetLabels: ".pilot-fleet-summary > span > span",
    fleetValues: ".pilot-fleet-summary b, .pilot-fleet-reading .pilot-kpi-value",
    account: ".dispatch-account-copy strong",
    finance: ".finance-analysis header p, .finance-analysis header strong, .finance-analysis header small, .finance-insights small, .finance-open",
    ticket: ".dispatch-ticket-schedule time, .dispatch-ticket-schedule strong, .dispatch-ticket-schedule > div",
    explorer: ".finance-metric-note, .finance-y-axis span, .finance-legend button, .finance-tools button",
  };
  const luminance = (color) => [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
    const c = color[i] / 255;
    return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const pixel = () => [...ctx.getImageData(0, 0, 1, 1).data];
  return Object.entries(selectors).map(([name, selector]) => {
    const nodes = [...document.querySelectorAll(selector)].filter((node) => node.getClientRects().length);
    return [name, nodes.map((node) => {
      const layers = [];
      for (let el = node; el; el = el.parentElement) layers.unshift(getComputedStyle(el).backgroundColor);
      ctx.clearRect(0, 0, 1, 1);
      for (const layer of layers) {
        ctx.fillStyle = layer;
        ctx.fillRect(0, 0, 1, 1);
      }
      const bg = pixel();
      const color = getComputedStyle(node).color;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const a = luminance(bg), b = luminance(pixel());
      return { color, bg, contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    })];
  });
}

function assertContrast(state) {
  browser("wait", ".attention-brief[data-attention=critical]");
  const samples = evaluate(`(${readings})()`);
  for (const [label, values] of samples) {
    assert.ok(values.length, `${state}: ${label} missing from fixture`);
    for (const { contrast, color, bg } of values) assert.ok(contrast >= 4.5,
      `${state}: ${label} is ${contrast.toFixed(2)}:1 (${color} on ${bg})`);
  }
  const minimum = Math.min(...samples.flatMap(([, values]) => values.map(({ contrast }) => contrast)));
  console.log(`${state}: ${minimum.toFixed(2)}:1 minimum`);
}

function theme(dark) {
  if (isDark() !== dark) browser("click", ".studio-theme");
  browser("wait", `html.${dark ? "midnight" : "signature"}`);
  assert.equal(isDark(), dark);
}

theme(false);
assertContrast("light");
theme(true);
assertContrast("dark");
theme(false);
assertContrast("light after switch");

// Open the authorized Fleet page from the same shell, then return to the dashboard.
browser("click", '.dispatch-rail button:has(svg.lucide-car)');
browser("wait", ".dispatch-workspace:not([data-active-tab=dashboard])");
browser("reload");
browser("wait", '.dispatch-workspace[data-active-tab=dashboard]');
assertContrast("light after navigation");
