// The ad network script (added by Ad_Comp on pages with ads) and the pages that never show ads.
export const AD_SCRIPT_SRC = "//monu.delivery/site/a/5/892ed4-6227-41b8-95d2-9c7cb4ffe471.js";

// The ad script keeps running after an in-app route change, so links to these pages load them fresh (PlannerLink)
// and the pages reload once if they still find it (NoAdsGuard).
export const AD_FREE_PATHS = ["/talent_tree"];

export function isAdFreePath(path: string): boolean {
  return AD_FREE_PATHS.includes(path);
}
