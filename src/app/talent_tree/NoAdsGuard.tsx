"use client"

import { useEffect } from "react";
import { AD_SCRIPT_SRC } from "../util/ads";

/**
 * Keeps an ad-free page ad-free. Links to it load it fresh (PlannerLink), but arriving by an in-app route change
 * (e.g. the browser's Back button from a page with ads) would keep that page's ad script running here, so reload
 * once without it.
 */
export default function NoAdsGuard() {
  useEffect(() => {
    if (document.querySelector(`script[src="${AD_SCRIPT_SRC}"]`)) window.location.reload();
  }, []);
  return null;
}
