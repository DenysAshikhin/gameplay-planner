import NoAdsGuard from "./NoAdsGuard";
import TalentTreePlanner from "./page_content";
import { TALENT_TREE_CREATOR } from "./credit";
import { buildMetadata } from "../util/seo";

// No <Ad_Comp />: this page stays ad-free (agreed with the planner's creator). Analytics load in page_content.

export const metadata = buildMetadata({
  title: "Talent Tree Planner",
  description: `Farmer Against Potatoes Idle (FAPI) talent tree planner by ${TALENT_TREE_CREATOR}: pick a class, set your talent priorities and step through the best order to spend talent points.`,
  path: "/talent_tree",
});

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

/**
 * Talent Tree Planner by 913887524gsd, rebuilt as a native page (logic ported from their planner, see engine.ts).
 *
 * @returns {JSX.Element} The planner.
 */
export default function Page() {
  return (
    <>
      <NoAdsGuard />
      <TalentTreePlanner />
    </>
  );
}
