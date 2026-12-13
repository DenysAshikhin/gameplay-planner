import { test as base, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

// Real game save (uuid scrubbed); the app renders the embedded default first, then swaps to this.
export const LATEST_SAVE = readFileSync(path.join(__dirname, "fixtures", "latest-save.json"), "utf8");
const FIXED_TIME = new Date("2026-10-01T12:00:00Z");

// Font metrics differ between Windows and Linux, so layout-sensitive snapshots are kept per platform.
export const PLATFORM = process.platform === "win32" ? "windows" : "linux";

export type SaveMode = "default" | "latest";

type Fixtures = {
  saveMode: SaveMode;
  pageErrors: string[];
};

export const test = base.extend<Fixtures>({
  saveMode: ["latest", { option: true }],
  pageErrors: [async ({ page, saveMode }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
      if (msg.type() === "warning") errors.push(`console warning: ${msg.text()}`);
    });
    page.on("response", (res) => {
      if (res.url().startsWith("http://localhost") && res.status() >= 400) errors.push(`http ${res.status()}: ${res.url()}`);
    });
    // Third-party scripts (ads, analytics) are blocked to keep renders deterministic and offline.
    await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
    await page.clock.setFixedTime(FIXED_TIME);
    await page.addInitScript(
      ({ save }) => {
        let seed = 42;
        Math.random = () => {
          seed = (seed * 1664525 + 1013904223) % 4294967296;
          return seed / 4294967296;
        };
        if (save !== null && !sessionStorage.getItem("e2e-seeded")) {
          localStorage.setItem("userData", save);
          sessionStorage.setItem("e2e-seeded", "1");
        }
      },
      { save: saveMode === "latest" ? LATEST_SAVE : null },
    );
    await use(errors);
    expect(errors.filter((e) => !isBlockedThirdPartyNoise(e) && !isKnownMainThreadTimingWarning(e))).toEqual([]);
  }, { auto: true }],
});

/** Console noise caused only by the third-party requests aborted above. */
function isBlockedThirdPartyNoise(error: string): boolean {
  return error.startsWith("console: Failed to load resource: net::ERR_FAILED");
}

/**
 * Known issue: heavy synchronous calculations (expeditions, farming) block the main thread after load, so
 * Chrome reports preloaded CSS chunks as unused. Follow-up: move those calculations to web workers.
 */
function isKnownMainThreadTimingWarning(error: string): boolean {
  return /^console warning: The resource http:\/\/localhost:\d+\/_next\/static\/chunks\/\S+\.css was preloaded using link preload but not used/.test(error);
}

/** Waits until the page's visible text stops changing (default-save render → real-save render → settled). */
export async function settledText(page: Page, quietMs = 1500): Promise<string> {
  let last = "";
  let stableSince = Date.now();
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const current = await page.locator("body").innerText();
    if (current !== last) {
      last = current;
      stableSince = Date.now();
    } else if (Date.now() - stableSince >= quietMs) {
      return current;
    }
    await page.waitForTimeout(250);
  }
  throw new Error("page text never settled");
}

/**
 * Serializes the rendered DOM: tags, text, form state, image files and key attributes.
 * Class names are excluded and image URLs reduced to file names, so styling/optimizer changes don't diff.
 */
export async function domSnapshot(page: Page): Promise<string> {
  await settledText(page);
  return page.locator("body").evaluate((body) => {
    const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "svg"]);
    const imageFile = (src: string): string => {
      const url = new URL(src, location.origin);
      const inner = url.pathname === "/_next/image" ? url.searchParams.get("url") ?? "" : url.pathname;
      const name = decodeURIComponent(inner.split("/").pop() ?? "");
      return name.replace(/\.[0-9a-f]{8,}(?=\.)/, "").replace(/^(.+?)\.[0-9a-z_-]{6,}(\.[a-z]+)$/i, "$1$2");
    };
    const lines: string[] = [];
    const walk = (el: Element, depth: number): void => {
      if (SKIP.has(el.tagName)) return;
      const html = el instanceof HTMLElement ? el : null;
      if (html && html.offsetParent === null && getComputedStyle(html).position !== "fixed" && el.tagName !== "BODY") return;
      const attrs: string[] = [];
      for (const name of ["alt", "aria-label", "title", "placeholder", "href", "type"]) {
        const value = el.getAttribute(name);
        if (value) attrs.push(`${name}=${JSON.stringify(value)}`);
      }
      if (el instanceof HTMLImageElement) attrs.push(`file=${imageFile(el.currentSrc || el.src)}`);
      if (el instanceof HTMLInputElement) {
        attrs.push(el.type === "checkbox" || el.type === "radio" ? `checked=${el.checked}` : `value=${JSON.stringify(el.value)}`);
        if (el.disabled) attrs.push("disabled");
      }
      if (el instanceof HTMLSelectElement) attrs.push(`value=${JSON.stringify(el.value)}`);
      if (el instanceof HTMLTextAreaElement) attrs.push(`value=${JSON.stringify(el.value)}`);
      const text = Array.from(el.childNodes)
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => (n.textContent ?? "").replace(/\s+/g, " ").trim())
        .filter((t) => t.length > 0)
        .join(" ");
      lines.push(`${"  ".repeat(depth)}${el.tagName.toLowerCase()}${attrs.length ? ` [${attrs.join(" ")}]` : ""}${text ? ` "${text}"` : ""}`);
      for (const child of Array.from(el.children)) walk(child, depth + 1);
    };
    walk(body, 0);
    return lines.join("\n");
  });
}

/** The talent tree once it runs on the browser's stored settings (the server first draws a first visit's planner). */
export const TALENT_TREE_READY = '.tt-page[data-settings="saved"]';

export async function openTalentTree(page: Page): Promise<void> {
  await page.goto("/talent_tree");
  await page.locator(TALENT_TREE_READY).waitFor();
}

export async function openSettled(page: Page, route: string): Promise<string> {
  await page.goto(route, { waitUntil: "networkidle" });
  return domSnapshot(page);
}

export { expect };
