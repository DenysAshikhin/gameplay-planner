import Link from "next/link";
import type { ComponentProps } from "react";
import { isAdFreePath } from "./ads";

/**
 * A link between planner pages: an in-app route change, except into an ad-free page, which loads fresh so no ad
 * script carries over (see AD_FREE_PATHS).
 */
export default function PlannerLink({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  return isAdFreePath(href) ? <a href={href} {...props} /> : <Link href={href} {...props} />;
}
