import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {
  CLASS_IDS,
  DEFAULT_PRIORITY_DATA,
  TalentMeta,
  planOrder,
  validatePriority,
  type ClassId,
  type PriorityMode,
} from "../src/app/talent_tree/engine";

// The ported engine (src/app/talent_tree/engine.ts) must give exactly the results of the creator's original app.js
// (unchanged copy in fixtures/talent-tree-upstream). Runs the original's simulation code in a sandbox, side by side
// with the port, on many seeded random setups.

const UPSTREAM = readFileSync(path.join(__dirname, "fixtures", "talent-tree-upstream", "app.js"), "utf8");

/** Upstream source from the line starting with `from` up to (not including) the line starting with `to`. */
function slice(from: string, to: string): string {
  const start = UPSTREAM.indexOf(`\n${from}`);
  const end = UPSTREAM.indexOf(`\n${to}`, start + 1);
  if (start < 0 || end < 0) throw new Error(`upstream app.js changed: cannot find ${from} .. ${to}`);
  return UPSTREAM.slice(start, end);
}

type UpstreamNode = { tier: string; level: number; cap: number; cooldown: number; state: string };
type UpstreamMeta = Record<string, UpstreamNode> & {
  currentStep: number;
  order: string[];
  loadOrder(order: string[]): void;
  stepToTarget(step: number): void;
  getNext10(): string[];
};

function loadUpstream() {
  // Upstream code exactly as written; only its DOM-bound globals (state, activePriorityConfig) are stand-ins.
  const code = [
    UPSTREAM.slice(0, UPSTREAM.indexOf("\nconst I18N")),
    slice("const MAX_TALENT_POINTS", "const state"),
    "const state = { selectedClass: 'farmer', points: 12, talentMeta: null };",
    "let currentConfig = null;",
    "function activePriorityConfig() { return currentConfig; }",
    slice("function deepcopy", "function detectLocale"),
    slice("class TalentMeta", "function readStorage"),
    slice("function calculatePriority", "function emit("),
    `
    // Upstream's "calculator:config-change" handler, minus rendering.
    function plan(classId, mode, config, points) {
      state.selectedClass = classId;
      state.points = points;
      currentConfig = config;
      state.talentMeta = new TalentMeta();
      let priorityOrder = config.priorityOrder;
      let disabled = new Set(config.disabledPriorityIds ?? []);
      if (mode === ADAPTIVE) {
        for (const id of priorityOrder) {
          if (state.talentMeta[id].tier !== "small") continue;
          if (disabled.has(id)) disabled.delete(id);
        }
      }
      return calculatePriority(priorityOrder, disabled).order;
    }
    function validate(classId, config) {
      state.selectedClass = classId;
      currentConfig = config;
      state.talentMeta = new TalentMeta();
      return validatePriority(config.priorityOrder, config.disabledPriorityIds);
    }
    function newMeta(classId, config) {
      state.selectedClass = classId;
      currentConfig = config;
      return new TalentMeta();
    }
    globalThis.api = { plan, validate, newMeta };
    `,
  ].join("\n");
  // The upstream code sets globalThis.api (the sandbox's global is `context`).
  const context: { api?: UpstreamApi } = {};
  vm.runInNewContext(code, context);
  if (!context.api) throw new Error("upstream code did not set api");
  return context.api;
}

type UpstreamApi = {
  plan(classId: ClassId, mode: PriorityMode, config: Config, points: number): string[];
  validate(classId: ClassId, config: Config): boolean;
  newMeta(classId: ClassId, config: Config): UpstreamMeta;
};

type Config = { priorityOrder: string[]; disabledPriorityIds: string[] };

/** Small seeded PRNG (mulberry32), so failures are reproducible. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomSetup(random: () => number) {
  const int = (n: number) => Math.floor(random() * n);
  const classId = CLASS_IDS[int(CLASS_IDS.length)];
  const mode: PriorityMode = random() < 0.5 ? "strict" : "adaptive";
  const base = DEFAULT_PRIORITY_DATA[classId][mode];
  const order = [...base.priorityOrder];
  let disabled = [...base.disabledPriorityIds];
  const shape = random();
  if (shape < 0.2) {
    // defaults as shipped
  } else if (shape < 0.6) {
    // a few swaps, like dragging icons around
    for (let i = int(5) + 1; i > 0; i--) {
      const a = int(order.length), b = int(order.length);
      [order[a], order[b]] = [order[b], order[a]];
    }
    disabled = order.filter(() => random() < 0.3);
  } else {
    for (let i = order.length - 1; i > 0; i--) {
      const j = int(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    disabled = order.filter(() => random() < random() * 0.8);
  }
  // Upstream keeps disabled talents at the end of the order (checkAndRender), but stored or mid-edit orders may not.
  const config: Config = { priorityOrder: order, disabledPriorityIds: order.filter((id) => disabled.includes(id)) };
  const r = random();
  const points = r < 0.15 ? int(13) : r < 0.85 ? int(250) : int(2500);
  return { classId, mode, config, points };
}

function portNodes(meta: TalentMeta) {
  return JSON.stringify(Object.keys(meta.nodes).sort().map((id) => [id, meta.nodes[id]]));
}

function upstreamNodes(meta: UpstreamMeta, ids: string[]) {
  return JSON.stringify([...ids].sort().map((id) => [id, { ...meta[id] }]));
}

test.describe("talent tree engine matches the original", () => {
  const upstream = loadUpstream();

  test("plans the same talent order", () => {
    const random = rng(1);
    for (let i = 0; i < 4000; i++) {
      const { classId, mode, config, points } = randomSetup(random);
      const expected = upstream.plan(classId, mode, structuredClone(config), points);
      const actual = planOrder(classId, mode, structuredClone(config), points);
      expect(actual, `case ${i}: ${JSON.stringify({ classId, mode, config, points })}`).toEqual(expected);
    }
  });

  test("accepts and rejects the same Strict priority orders", () => {
    const random = rng(2);
    for (let i = 0; i < 3000; i++) {
      const { classId, config } = randomSetup(random);
      const expected = upstream.validate(classId, structuredClone(config));
      const actual = validatePriority(classId, structuredClone(config).priorityOrder, config.disabledPriorityIds);
      expect(actual, `case ${i}: ${JSON.stringify({ classId, config })}`).toBe(expected);
    }
  });

  test("shows the same tree while stepping and changing settings", () => {
    const random = rng(3);
    for (let session = 0; session < 300; session++) {
      let { classId, mode, config, points } = randomSetup(random);
      // One tree per session, reused across changes like upstream's state.talentMeta.
      const theirs = upstream.newMeta(classId, structuredClone(config));
      const ours = new TalentMeta(classId, [...config.priorityOrder]);
      const ids = Object.keys(ours.nodes);
      let step = 0;
      for (let action = 0; action < 40; action++) {
        const r = random();
        if (r < 0.25) {
          // settings changed (priorities, mode or points; same class): re-plan, then go back to the current step
          const next = randomSetup(random);
          mode = next.mode;
          points = next.points;
          if (next.classId === classId) config = next.config;
          step = Math.min(step, points);
          theirs.loadOrder(upstream.plan(classId, mode, structuredClone(config), points));
          theirs.stepToTarget(step);
          ours.loadOrder(planOrder(classId, mode, structuredClone(config), points));
          ours.stepToTarget(step);
        } else {
          // Previous / Next / Next 10 / Reset / Jump to Step
          const moves = [step - 1, step + 1, step + 10, 0, Math.floor(random() * (points + 1))];
          step = Math.max(0, Math.min(moves[Math.floor(random() * moves.length)], points));
          theirs.stepToTarget(step);
          ours.stepToTarget(step);
        }
        const where = `session ${session}, action ${action}`;
        expect(ours.order, where).toEqual(theirs.order);
        expect(ours.currentStep, where).toBe(theirs.currentStep);
        expect(ours.getNextTalents(), where).toEqual(theirs.getNext10());
        expect(portNodes(ours), where).toBe(upstreamNodes(theirs, ids));
      }
    }
  });
});
