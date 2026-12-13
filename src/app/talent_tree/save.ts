// Reads the save the player imported on the site's Upload page, so the planner can start from their real tree.
import { CLASS_IDS, TALENT_TREE_DATA, TIERS, type ClassId } from "./engine";

// Planner class id -> the save's name for that class's talents. In-game class numbers 1-6 follow CLASS_IDS order.
const SAVE_NAMES: Record<ClassId, string> = {
  farmer: "Agro",
  smasher: "Demo",
  hoer: "Digger",
  harvester: "Reaper",
  rancher: "Cowboy",
  freeloader: "Scrounger",
};

export type PlayerSave = {
  /** The class the player is on in game, or null. */
  currentClass: ClassId | null;
  /**
   * The class's talents in the order the player spent points in game, or null when the save has no usable order.
   * A save lists a class's 16 talents as the tree's small, then medium, then large talents (TALENT_TREE_DATA order).
   */
  history(classId: ClassId): string[] | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A talent slot's level in the save (`{assigned, nextAt}`), or null if it is not one. */
function assignedLevel(slot: unknown): number | null {
  return isRecord(slot) && typeof slot.assigned === "number" ? slot.assigned : null;
}

/** The imported save, or null when none was imported (the site keeps a built-in example save until then). */
export function readPlayerSave(): PlayerSave | null {
  let data: unknown = null;
  try {
    if (!(Number(JSON.parse(localStorage.getItem("lastUpload") ?? "0")) > 0)) return null;
    data = JSON.parse(localStorage.getItem("userData") ?? "null");
  } catch {
    return null;
  }
  if (!isRecord(data)) return null;
  const save = data;
  return {
    currentClass: CLASS_IDS[Number(save.CurrentClass) - 1] ?? null,
    history(classId) {
      const order = save[`Order${SAVE_NAMES[classId]}Talents`];
      const talents = save[`${SAVE_NAMES[classId]}Talents`];
      if (!Array.isArray(order) || !Array.isArray(talents)) return null;
      const tree = TALENT_TREE_DATA[classId];
      const slots = TIERS.flatMap((tier) => tree[tier]);
      const ids: string[] = [];
      for (const index of order) {
        const id = typeof index === "number" ? slots[index] : undefined;
        if (id === undefined) return null;
        ids.push(id);
      }
      // The order must add up to the levels the save shows, or it is not this tree's full history.
      const levels: Record<string, number> = {};
      for (const id of ids) levels[id] = (levels[id] ?? 0) + 1;
      const matches = slots.every((id, index) => (levels[id] ?? 0) === (assignedLevel(talents[index]) ?? 0));
      return matches ? ids : null;
    },
  };
}
