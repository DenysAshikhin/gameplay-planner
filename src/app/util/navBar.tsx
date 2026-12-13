import Image from "next/image";
import PlannerLink from "./PlannerLink";

import file_upload from "@images/icons/file_upload.svg";
import signpost from "@images/icons/signpost.svg";
import paw_plus from "@images/icons/paw_plus.svg";
import badge from "@images/icons/badge.svg";
import farming from "@images/icons/farming.svg";
import contagion from "@images/icons/contagion.svg";
import gear_lightgray from "@images/icons/gear_lightgray.svg";
import star from "@images/icons/star.svg";
import pickaxe from "@images/icons/pickaxe.svg";
import paper_scroll from "@images/icons/paper_scroll.svg";
import heart from "@images/icons/heart.svg";
import milk from "@images/icons/milk.svg";
import sword_shield from "@images/icons/sword_shield.svg";
import hand_book from "@images/icons/handbook.svg";
import talent_tree from "@images/icons/talent_tree.svg";
import { TALENT_TREE_CREATOR } from "../talent_tree/credit";

/**
 * Renders the global navigation bar for the gameplay planner, linking to each
 * major section of the site with iconography for quick recognition.
 *
 * @returns {JSX.Element} Vertical navigation column of route links.
 */
const NavBar = ({ }) => {
    return (
    <div
      style={{
        width: "53px",
        height: '100%',
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-evenly",
        position: "relative",
        backgroundColor: "#1F1B24",
      }}
    >
      {/* Landing/Upload Page */}
      <PlannerLink href="/" title="navigation to home (file/save uploade) page" aria-label="Upload / Home">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Upload / Home</span>
          <div style={{ width: "38px", height: "38px", position: "relative" }}>
            <Image
              alt="file uploade icon page navigation to cards page"
              fill
              sizes="38px"
              src={file_upload}
            />
          </div>
        </div>
      </PlannerLink>

      {/* Expedition Page */}
      <PlannerLink href="/expeditions" title="navigation to expeditions page" aria-label="Expeditions">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Expeditions</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="signpost icon page navigation to expeditions page"
              fill
              sizes="42px"
              src={signpost}
            />
          </div>
        </div>
      </PlannerLink>

      {/* Zones */}
      <PlannerLink href="/zones" title="navigation to zones (expedition) page" aria-label="Zones">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Zones</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="shield through a sword icon page navigation to expeditions 2 page"
              fill
              sizes="42px"
              src={sword_shield}
            />
          </div>
        </div>
      </PlannerLink>

      {/* Pets Page */}
      <PlannerLink
        href="/pets"
        title="navigation to pets (combos and team builder) page"
        aria-label="Pets / Team Builder"
      >
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Pets / Team Builder</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="dog paw icon page navigation to pet page"
              fill
              sizes="42px"
              src={paw_plus}
            />
          </div>
        </div>
      </PlannerLink>


      {/* Cards Page */}
      <PlannerLink href="/cards" title="navigation to cards page" aria-label="Cards / Charges">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Cards / Charges</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="personal badge icon page navigation to cards page"
              fill
              sizes="42px"
              src={badge}
            />

          </div>
        </div>
      </PlannerLink>


      {/* Farming Page */}
      <PlannerLink href="/farming" title="navigation to farming page" aria-label="Farming">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Farming</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="farming icon page navigation to farming"
              fill
              sizes="42px"
              src={farming}
            />
          </div>
        </div>
      </PlannerLink>

      {/* Contagion Page */}
      <PlannerLink href="/contagion" title="navigation to contagion (grasshopper) page" aria-label="Contagion">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Contagion</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="navigation to contagion (grasshopper) page"
              fill
              sizes="42px"
              src={contagion}
            />
          </div>
        </div>
      </PlannerLink>

      {/* Protein/assembly Page */}
      <PlannerLink href="/protein" title="navigation to protein (assemblies) page" aria-label="Protein / Assembly">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Protein / Assembly</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="mechanical gear icon page navigation to protein page"
              fill
              sizes="42px"
              src={gear_lightgray}
            />
          </div>
        </div>
      </PlannerLink>


      {/* Residue Page */}
      <PlannerLink href="/residue" title="navigation to residue (milk) page" aria-label="Residue / Milk">
        <div
          className="navItem inverseX"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Residue / Milk</span>
          <div
            style={{
              width: "50px",
              height: "50px",
              position: "relative",
            }}
          >
            <Image
              alt="milk carton navigation to residue page"
              fill
              sizes="50px"
              src={milk}
            />
          </div>
        </div>
      </PlannerLink>

      {/* Infinity Corner Page */}
      <PlannerLink href="/infinity_corner" title="navigation to infinity corner page" aria-label="Infinity Corner">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Infinity Corner</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="star shape navigation to infinity corner page"
              fill
              sizes="42px"
              src={star}
            />
          </div>
        </div>
      </PlannerLink>

      {/* Outposts Page */}
      <PlannerLink href="/outposts" title="navigation to outposts page" aria-label="Outposts">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Outposts</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="star shape navigation to outposts page"
              fill
              sizes="42px"
              src={pickaxe}
            />
          </div>
        </div>
      </PlannerLink>

      {/* Talent Tree Page */}
      <PlannerLink href="/talent_tree" title={`navigation to talent tree planner (by ${TALENT_TREE_CREATOR})`} aria-label="Talent Tree">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <span className="sr-only">Talent Tree</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="talent tree icon page navigation to talent tree planner"
              fill
              sizes="42px"
              src={talent_tree}
            />
          </div>
        </div>
      </PlannerLink>

      {/* Guides Page */}
      <PlannerLink href="/guides" title="navigation to guides page" aria-label="Guides">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Guides</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="vertical paper scroll navigation to guides page"
              fill
              sizes="42px"
              src={paper_scroll}
            />
          </div>
        </div>
      </PlannerLink>

      {/* Donation Redirect */}
      <PlannerLink href="/gratitude" title="navigation to donate" aria-label="Gratitude / Support">
        <div
          className="navItem"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            // margin: "16px 0",
          }}
        >
          <span className="sr-only">Gratitude / Support</span>
          <div
            style={{
              width: "42px",
              height: "42px",
              position: "relative",
            }}
          >
            <Image
              alt="light gray heart icon navigation to gratiuity and discord link"
              fill
              sizes="42px"
              src={heart}
            />
          </div>
        </div>
      </PlannerLink>
    </div>
  );
};

export default NavBar;
