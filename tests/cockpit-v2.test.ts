import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  compactMAD,
  comparableDelta,
  formatMAD,
  formatPct,
  formatSigned,
  greetingFirst,
  lateLabel,
  monthToDateWindow,
  occupancyRate,
  parsePlate,
  returnSeverity,
  sortActions,
  sortMovements,
  statusLine,
} from "@/lib/cockpit/dashboard-cockpit";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import type { ActionItemData, MovementRow } from "@/lib/cockpit/dashboard-types";

const css = readFileSync(resolve(process.cwd(), "src/app/tokens.css"), "utf8");
const cssValues = css.replace(/\/\*[\s\S]*?\*\//g, "");