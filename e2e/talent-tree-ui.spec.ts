import { test, expect } from "./support";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

// /talent_tree must behave exactly like the creator's original planner (unchanged copy in
// fixtures/talent-tree-upstream). Opens both side by side, does the same random clicks, drags, typing and reloads on
// each, and compares everything the planner shows (and stores) after every action.

const UPSTREAM_DIR = path.join(__dirname, "fixtures", "talent-tree-upstream");
const ICON_DIR = path.join(__dirname, "..", "public", "images", "talent_tree");
const UPSTREAM_URL = "http://upstream.test/index.html";
const CLASSES = ["farmer", "smasher", "hoer", "harvester", "rancher", "freeloader"];

async function openUpstream(page: Page) {
  const theirs = await page.context().newPage();
  // Same fixed clock as our page (support.ts), so the 350 ms double-click rule behaves the same on both.
  await theirs.clock.setFixedTime(new Date("2026-10-01T12:00:00Z"));
  await theirs.route("http://upstream.test/**", async (route) => {
    const file = decodeURIComponent(new URL(route.request().url()).pathname).slice(1);
    const fromAssets = file.startsWith("assets/");
    const filePath = fromAssets ? path.join(ICON_DIR, file.slice("assets/".length)) : path.join(UPSTREAM_DIR, file);
    const type = file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : file.endsWith(".png") ? "image/png" : "text/html";
    await route.fulfill({ body: readFileSync(filePath), contentType: type });
  });
  await theirs.goto(UPSTREAM_URL);
  await theirs.locator("#treeBoard .talent-card").first().waitFor();
  return theirs;
}

/** Everything the planner shows, in the same shape for both pages. */
async function plannerState(page: Page, ours: boolean) {
  return page.evaluate(({ ours, key }) => {
    const q = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel));
    const value = (sel: string) => document.querySelector<HTMLInputElement | HTMLSelectElement>(sel)?.value;
    // Ours renders the notice only while it is open; the original keeps it in the page and hides it.
    const noticeShown = ours
      ? document.querySelector("#msgboxBackdrop") !== null
      : document.querySelector<HTMLElement>("#msgboxBackdrop")?.hidden === false;
    const text = (sel: string) => document.querySelector(sel)?.textContent?.trim();
    const stored = JSON.parse(localStorage.getItem(key) ?? "null");
    const priorityRows = q(ours ? ".tt-priority-row" : ".priority-row").map((row) =>
      [row.dataset.talentId, row.classList.contains("selected"), row.classList.contains("disabled")].join(":"),
    );
    const tree = ours
      ? q(".tt-talent-card").map((card) => `${card.dataset.talentId}:${card.dataset.state}:${card.querySelector(".tt-talent-count")?.textContent}`)
      : q(".talent-card").map((card) => {
          const state = Array.from(card.classList).find((c) => c.startsWith("state-"))?.slice(6);
          return `${card.querySelector(".talent-icon")?.getAttribute("alt")}:${state}:${card.querySelector(".talent-count")?.textContent}`;
        });
    return {
      activeClass: document.querySelector<HTMLElement>(ours ? ".tt-class-option.active" : ".class-option.active")?.dataset.classId,
      activeMode: document.querySelector<HTMLElement>("[data-priority-mode].active")?.dataset.priorityMode,
      modeHint: text("#priorityModeHint"),
      toggleButton: text("#priorityToggleButton"),
      priorityRows,
      stageTitle: text("#stageTitle"),
      step: text("#currentStepValue"),
      points: value("#pointsInput"),
      stepInput: value("#stepInput"),
      stepInputMax: document.querySelector("#stepInput")?.getAttribute("max"),
      range: value("#stepRange"),
      rangeMax: document.querySelector("#stepRange")?.getAttribute("max"),
      next10: q("#nextTalentsList [data-talent-id]").map((el) => el.dataset.talentId),
      tree,
      language: value("#languageSelect"),
      notice: noticeShown,
      noticeText: noticeShown ? text("#msgboxMessage") : null,
      stored: stored && { localeChoice: stored.localeChoice, selectedClass: stored.selectedClass, plans: stored.plans },
    };
  }, { ours, key: "talent-tree-ui:v2026.05.15" });
}

/** Small seeded PRNG (mulberry32), so failures are reproducible. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Action = { label: string; run(page: Page, ours: boolean): Promise<void> };

async function randomAction(page: Page, random: () => number): Promise<Action> {
  const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)];
  const order = await page.locator(".tt-priority-row").evaluateAll((rows: HTMLElement[]) => rows.map((row) => row.dataset.talentId ?? ""));
  const noticeOpen = (await page.locator("#msgboxBackdrop").count()) > 0;
  const rowSel = (ours: boolean, id: string) => `${ours ? ".tt-priority-row" : ".priority-row"}[data-talent-id="${id}"]`;
  if (noticeOpen) return { label: "close notice", run: (p) => p.locator("#msgboxOkButton").click() };

  const r = random();
  if (r < 0.06) {
    const id = pick(CLASSES);
    return { label: `class ${id}`, run: (p) => p.locator(`[data-class-id="${id}"]`).click() };
  }
  if (r < 0.12) {
    const mode = pick(["strict", "adaptive"]);
    return { label: `mode ${mode}`, run: (p) => p.locator(`[data-priority-mode="${mode}"]`).click() };
  }
  if (r < 0.32) {
    const id = pick(order);
    return { label: `click priority ${id}`, run: (p, ours) => p.locator(rowSel(ours, id)).click() };
  }
  if (r < 0.44) {
    const action = pick(["toggle", "left", "right", "left", "right", "reset"]);
    return { label: `priority ${action}`, run: (p) => p.locator(`[data-priority-action="${action}"]`).click() };
  }
  if (r < 0.54) {
    const from = pick(order), to = pick(order);
    // Drop on the "before" or "after" part of the target: its exact middle is where one turns into the other, and
    // sub-pixel layout differences between the two pages could round either way there. The original's list is one
    // row (before = left part); ours runs down two columns (before = upper part).
    const side = random() < 0.5 ? 0.25 : 0.75;
    return {
      label: `drag ${from} onto ${side < 0.5 ? "before" : "after"} part of ${to}`,
      run: async (p, ours) => {
        const target = p.locator(rowSel(ours, to));
        const box = await target.boundingBox();
        const w = box?.width ?? 64, h = box?.height ?? 64;
        const targetPosition = ours ? { x: w / 2, y: h * side } : { x: w * side, y: h / 2 };
        await p.locator(rowSel(ours, from)).dragTo(target, { targetPosition });
      },
    };
  }
  if (r < 0.62) {
    const points = String(pick([0, 1, 5, 12, 12, 30, 60, 150, 400, -3, 20000]));
    return {
      label: `points ${points}`,
      run: async (p) => {
        await p.locator("#pointsInput").fill(points);
        await p.locator("#pointsInput").blur();
      },
    };
  }
  if (r < 0.82) {
    const action = pick(["prev", "next", "next", "next10", "next10", "reset"]);
    return { label: `step ${action}`, run: (p) => p.locator(`[data-action="${action}"]`).click() };
  }
  if (r < 0.9) {
    const step = String(Math.floor(random() * 60));
    return {
      label: `jump to ${step}`,
      run: async (p) => {
        await p.locator("#stepInput").fill(step);
        await p.locator("#stepInput").blur();
      },
    };
  }
  if (r < 0.95) {
    const max = Number(await page.locator("#stepRange").getAttribute("max"));
    const step = String(Math.floor(random() * (max + 1)));
    return { label: `slider ${step}`, run: (p) => p.locator("#stepRange").fill(step) };
  }
  if (r < 0.98) {
    const lang = pick(["auto", "en", "zh"]);
    return { label: `language ${lang}`, run: async (p) => { await p.locator("#languageSelect").selectOption(lang); } };
  }
  return {
    label: "reload",
    run: async (p, ours) => {
      await p.reload();
      // Ours: wait until the planner runs on the stored settings (the server draws a first visit's planner).
      await p.locator(ours ? '.tt-page[data-settings="saved"]' : ".talent-card").first().waitFor();
    },
  };
}

// Wide enough that neither priority list scrolls sideways, so a drag starts and ends on the same icons in both.
test.use({ viewport: { width: 1900, height: 1000 } });

// TT_UI_RUNS=30 for a longer check by hand; CI runs 6.
const RUNS = Number(process.env.TT_UI_RUNS ?? 6);
for (const seed of Array.from({ length: RUNS }, (_, i) => 11 + i)) {
  test(`talent tree behaves like the original (run ${seed})`, async ({ page }) => {
    test.setTimeout(600_000);
    const theirs = await openUpstream(page);
    await page.goto("/talent_tree");
    await page.locator('.tt-page[data-settings="saved"]').waitFor();
    expect(await plannerState(page, true)).toEqual(await plannerState(theirs, false));

    const random = rng(seed);
    const done: string[] = [];
    // Known bug in the original, not copied: changing the language empties its "Next 10 Talents" list until the
    // next step or setting change. Ours keeps showing the list.
    let afterLanguageChange = false;
    for (let i = 0; i < 70; i++) {
      const action = await randomAction(page, random);
      done.push(action.label);
      await action.run(theirs, false);
      await action.run(page, true);
      const [ourState, theirState] = [await plannerState(page, true), await plannerState(theirs, false)];
      if (action.label.startsWith("language")) afterLanguageChange = true;
      if (theirState.next10.length > 0) afterLanguageChange = false;
      if (afterLanguageChange && theirState.next10.length === 0) theirState.next10 = ourState.next10;
      expect(ourState, `after: ${done.join(" → ")}`).toEqual(theirState);
    }
  });
}
