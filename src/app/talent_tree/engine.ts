// Talent Tree Planner engine, ported from 913887524gsd's planner
// (https://github.com/913887524gsd/fapi-talent-tree-planner, MIT, upstream commit 60dcc9c; shown on this site with
// their permission). The data and the simulation below follow upstream app.js statement for statement, so results
// are identical: e2e/talent-tree-engine.spec.ts checks this against an unchanged copy of upstream app.js in
// e2e/fixtures/talent-tree-upstream/. Only change: the class is passed in instead of read from upstream's global
// state, and talents live in `nodes` instead of on the TalentMeta object itself.

export const CLASS_IDS = ["farmer", "smasher", "hoer", "harvester", "rancher", "freeloader"] as const;
export type ClassId = (typeof CLASS_IDS)[number];
export const TIERS = ["small", "medium", "large"] as const;
export type Tier = (typeof TIERS)[number];
export type PriorityMode = "strict" | "adaptive";
export type Locale = "en" | "zh";
export type TalentState = "ready" | "locked" | "active" | "cooling";
export type PriorityConfig = { priorityOrder: string[]; disabledPriorityIds: string[] };
export type TalentNode = { tier: Tier; level: number; cap: number; cooldown: number; state: TalentState };

export const TALENT_TREE_DATA: Record<ClassId, Record<Tier, string[]>> = {
  farmer: {
    small: ["atk", "conicon", "lck", "milk", "cal", "fry", "cexp", "hpt", "pexp"],
    medium: ["con+", "swp", "pro", "seed", "reinc", "sexp"],
    large: ["uniq"],
  },
  smasher: {
    small: ["hp", "str", "agi", "pcap", "renown", "leff", "prnk", "cexp", "fer"],
    medium: ["str+", "skp", "ir", "seed", "cpow", "sexp"],
    large: ["uniq"],
  },
  hoer: {
    small: ["atk", "conicon", "agi", "milk", "hpt", "lqty", "fer", "pcap", "renown"],
    medium: ["agi+", "cpow", "seed", "ir", "sexp", "reinc"],
    large: ["uniq"],
  },
  harvester: {
    small: ["hp", "str", "dex", "renown", "prnk", "lqty", "fer", "pcap", "fry"],
    medium: ["str+", "swp", "res", "seed", "sexp", "pro"],
    large: ["uniq"],
  },
  rancher: {
    small: ["atk", "conicon", "dex", "cal", "hpt", "milk", "lqty", "renown", "prnk"],
    medium: ["dex+", "reinc", "cpow", "seed", "sexp", "skp"],
    large: ["uniq"],
  },
  freeloader: {
    small: ["hp", "str", "lck", "cal", "leff", "fry", "lqty", "pexp", "cexp"],
    medium: ["lck+", "res", "ir", "seed", "pro", "sexp"],
    large: ["uniq"],
  },
};

export const ADAPTIVE = "adaptive";
export const STRICT = "strict";
export const PRIORITY_MODES: PriorityMode[] = [STRICT, ADAPTIVE];

export const DEFAULT_PRIORITY_DATA: Record<ClassId, Record<PriorityMode, PriorityConfig>> = {
  farmer: {
    strict: {
      priorityOrder: ["uniq", "swp", "sexp", "reinc", "fry", "hpt", "milk", "pexp", "seed", "atk", "con+", "pro", "conicon", "lck", "cal", "cexp"],
      disabledPriorityIds: ["con+", "pro", "conicon", "lck", "cal", "cexp"],
    },
    adaptive: {
      priorityOrder: ["uniq", "swp", "sexp", "fry", "hpt", "con+", "pro", "seed", "reinc", "atk", "conicon", "lck", "milk", "cal", "cexp", "pexp"],
      disabledPriorityIds: ["seed", "con+", "pro", "reinc", "atk", "conicon", "lck", "milk", "cal", "cexp", "pexp"],
    },
  },
  smasher: {
    strict: {
      priorityOrder: ["uniq", "skp", "sexp", "seed", "pcap", "renown", "cexp", "str+", "prnk", "hp", "ir", "cpow", "str", "agi", "leff", "fer"],
      disabledPriorityIds: ["ir", "cpow", "str", "agi", "leff", "fer"],
    },
    adaptive: {
      priorityOrder: ["uniq", "skp", "sexp", "cexp", "pcap", "str+", "ir", "seed", "cpow", "hp", "str", "agi", "renown", "leff", "prnk", "fer"],
      disabledPriorityIds: ["str+", "ir", "seed", "cpow", "hp", "str", "agi", "renown", "leff", "prnk", "fer"],
    },
  },
  hoer: {
    strict: {
      priorityOrder: ["uniq", "seed", "sexp", "reinc", "renown", "milk", "pcap", "cpow", "atk", "conicon", "agi+", "ir", "agi", "hpt", "lqty", "fer"],
      disabledPriorityIds: ["agi+", "ir", "agi", "hpt", "lqty", "fer"],
    },
    adaptive: {
      priorityOrder: ["uniq", "seed", "sexp", "reinc", "renown", "agi+", "cpow", "ir", "atk", "conicon", "agi", "milk", "hpt", "lqty", "fer", "pcap"],
      disabledPriorityIds: ["agi+", "cpow", "ir", "atk", "conicon", "agi", "milk", "hpt", "lqty", "pcap", "fer"],
    },
  },
  harvester: {
    strict: {
      priorityOrder: ["uniq", "pro", "sexp", "seed", "renown", "pcap", "prnk", "res", "hp", "fry", "str+", "swp", "str", "dex", "lqty", "fer"],
      disabledPriorityIds: ["str+", "swp", "str", "dex", "lqty", "fer"],
    },
    adaptive: {
      priorityOrder: ["uniq", "pro", "sexp", "res", "prnk", "str+", "swp", "seed", "hp", "str", "dex", "renown", "lqty", "fer", "pcap", "fry"],
      disabledPriorityIds: ["fry", "hp", "pcap", "renown", "seed", "str+", "swp", "str", "dex", "lqty", "fer"],
    },
  },
  rancher: {
    strict: {
      priorityOrder: ["uniq", "cpow", "sexp", "reinc", "renown", "milk", "prnk", "seed", "atk", "conicon", "dex+", "skp", "dex", "cal", "hpt", "lqty"],
      disabledPriorityIds: ["dex+", "skp", "dex", "cal", "hpt", "lqty"],
    },
    adaptive: {
      priorityOrder: ["uniq", "cpow", "sexp", "reinc", "milk", "dex+", "seed", "skp", "atk", "conicon", "dex", "cal", "hpt", "lqty", "renown", "prnk"],
      disabledPriorityIds: ["conicon", "atk", "seed", "prnk", "renown", "dex+", "skp", "dex", "cal", "hpt", "lqty"],
    },
  },
  freeloader: {
    strict: {
      priorityOrder: ["uniq", "ir", "sexp", "seed", "pexp", "cexp", "res", "cal", "hp", "str", "lck+", "pro", "lck", "leff", "fry", "lqty"],
      disabledPriorityIds: ["lck+", "pro", "lck", "leff", "fry", "lqty"],
    },
    adaptive: {
      priorityOrder: ["uniq", "ir", "sexp", "pexp", "res", "pro", "lck+", "seed", "hp", "str", "lck", "cal", "leff", "fry", "lqty", "cexp"],
      disabledPriorityIds: ["lck+", "cexp", "str", "hp", "cal", "seed", "lck", "leff", "fry", "lqty"],
    },
  },
};

export const BRANCH_INDEXES: { small: number[][]; medium: number[][] } = {
  small: [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
  ],
  medium: [
    [0, 1],
    [2, 3],
    [4, 5],
  ],
};

export const COOLDOWN: Record<Tier, number> = {
  small: 5,
  medium: 10,
  large: 20,
};


export const I18N: Record<Locale, Record<string, string>> = {
  en: {
    title: "Talent Tree Planner",
    points: "Talent Points",
    language: "Language",
    languageAuto: "Auto",
    classSelector: "Class",
    currentStep: "Step",
    nextTalentsTitle: "Next 10 Talents",
    priorityTitle: "Priority",
    priorityModeStrict: "Strict",
    priorityModeAdaptive: "Adaptive",
    priorityHintStrict: "Exact priority only",
    priorityHintAdaptive: "Auto-fill small talents",
    dragHintDesktop: "Drag icons to sort",
    doubleClickHint: "Double click to enable/disable",
    jumpToStep: "Jump to Step",
    prevStep: "Previous",
    nextStep: "Next",
    next10Steps: "Next 10",
    resetSim: "Reset",
    resetPriority: "Reset",
    moveLeft: "Move Left",
    moveRight: "Move Right",
    disableTalent: "Disable",
    enableTalent: "Enable",
    msgboxTitle: "Warning",
    criticalTalentMsg: "The new configuration is not viable for long-term simulation.",
    msgboxOk: "OK",
    stageTitlePrefix: "Talent Tree",
    class_farmer: "Farmer",
    class_smasher: "Smasher",
    class_hoer: "Hoer",
    class_harvester: "Harvester",
    class_rancher: "Rancher",
    class_freeloader: "Freeloader",
  },
  zh: {
    title: "天赋树规划器",
    points: "天赋点",
    language: "语言",
    languageAuto: "自动",
    classSelector: "职业",
    currentStep: "步骤",
    nextTalentsTitle: "接下来 10 个天赋",
    priorityTitle: "天赋优先级",
    priorityModeStrict: "精确分配",
    priorityModeAdaptive: "自动补全",
    priorityHintStrict: "仅按优先级",
    priorityHintAdaptive: "自动补小天赋",
    dragHintDesktop: "拖拽图标排序",
    doubleClickHint: "双击可启用/禁用天赋",
    jumpToStep: "跳转步数",
    prevStep: "上一步",
    nextStep: "下一步",
    next10Steps: "下十步",
    resetSim: "重置",
    resetPriority: "重置",
    moveLeft: "左移",
    moveRight: "右移",
    disableTalent: "禁用",
    enableTalent: "启用",
    msgboxTitle: "警告",
    criticalTalentMsg: "新配置无法支持长期模拟。",
    msgboxOk: "确定",
    stageTitlePrefix: "天赋树",
    class_farmer: "农夫",
    class_smasher: "粉碎者",
    class_hoer: "锄地者",
    class_harvester: "收割者",
    class_rancher: "牧场主",
    class_freeloader: "拾荒者",
  },
};


export const MAX_TALENT_POINTS = 10000;

/** How many upcoming talents the planner lists (upstream's "Next 10"), and how far "Next 10" steps. */
export const NEXT_TALENTS_SHOWN = 10;

function deepcopy<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

/** Upstream reads a talent's tier from state.talentMeta; the tier only depends on the class's tree. */
export function tierOf(classId: ClassId, id: string): Tier {
  const tree = TALENT_TREE_DATA[classId];
  return tree.small.includes(id) ? "small" : tree.medium.includes(id) ? "medium" : "large";
}

export function defaultPriorityConfig(classId: ClassId, mode: PriorityMode): PriorityConfig {
  const priorityData = DEFAULT_PRIORITY_DATA[classId]?.[mode] ?? DEFAULT_PRIORITY_DATA[classId]?.adaptive;
  return {
    priorityOrder: [...priorityData.priorityOrder],
    disabledPriorityIds: [...priorityData.disabledPriorityIds],
  };
}

export class TalentMeta {
  classId: ClassId;
  priorityOrder: string[];
  currentStep: number;
  order: string[];
  nodes: Record<string, TalentNode>;

  constructor(classId: ClassId, priorityOrder: string[]) {
    this.classId = classId;
    this.priorityOrder = priorityOrder;
    this.currentStep = 0;
    this.order = [];
    this.nodes = {};

    this.reset();
  }

  reset() {
    const tree = TALENT_TREE_DATA[this.classId];
    const count = this.order.reduce<Record<string, number>>((acc, id) => (acc[id] = (acc[id] || 0) + 1, acc), {});

    this.currentStep = 0;
    TIERS.forEach(tier => {
      tree[tier].forEach(id => {
        this.nodes[id] = {
          tier: tier, level: 0, cap: count[id] ?? 0, cooldown: 0,
          state: tier === "small" ? "ready" : "locked"
        };
      });
    });
  }

  loadOrder(order: string[]) {
    this.order = order;
    const currentStep = this.currentStep;
    this.reset();
    this.stepToTarget(currentStep);
  }

  calcPushOrder(selectId: string) {
    this.order.push(selectId);
    this.nextStep();
  }

  isBetterOrder(otherMeta: TalentMeta) {
    for (const id of this.priorityOrder) {
      if (this.nodes[id].level > otherMeta.nodes[id].level) return true;
      if (this.nodes[id].level < otherMeta.nodes[id].level) return false;
    }
    return false;
  }

  calcGetActived(selectId: string) {
    return this.nodes[selectId].level > 0;
  }

  calcGetLocked(selectId: string) {
    return this.nodes[selectId].state === "locked";
  }

  calcGetReady(selectId: string) {
    return this.nodes[selectId].state === "ready" ||
           this.nodes[selectId].state === "locked";
  }

  calcGetSerialized() {
    const obj: Record<string, { state: TalentState; cooldown: number }> = {};
    for (const id of this.priorityOrder) {
      obj[id] = {state: this.nodes[id].state, cooldown: this.nodes[id].cooldown};
    }
    const sortedKeys = Object.keys(obj).sort();
    const newObj: typeof obj = {};
    sortedKeys.forEach(key => {
      newObj[key] = obj[key];
    });
    return JSON.stringify(newObj);
  }

  checkState(currentSelectId: string | undefined) {
    const tree = TALENT_TREE_DATA[this.classId];
    // check medium unlock state
    for (let i = 0; i < 3; i++) {
      let locked = false;
      for (const idx of BRANCH_INDEXES.small[i])
        locked = locked || (this.nodes[tree.small[idx]].level === 0);

      for (const idx of BRANCH_INDEXES.medium[i]) {
        const node = this.nodes[tree.medium[idx]];
        if (locked) node.state = "locked";
        else if (node.state === "locked") node.state = "ready";
      }
    }
    // check large unlock state
    let locked = false;
    for (let i = 0; i < 3; i++)
      for (const idx of BRANCH_INDEXES.medium[i])
        locked = locked || (this.nodes[tree.medium[idx]].level === 0);
    const node = this.nodes[tree.large[0]];
    if (locked) node.state = "locked";
    else if (node.state === "locked") node.state = "ready";
    // check active/cooling/ready state
    for (const id of this.priorityOrder) {
      const node = this.nodes[id];
      if (id === currentSelectId) node.state = "active";
      else if (node.cooldown > 0) node.state = "cooling";
      else if (node.state !== "locked") node.state = "ready";
    }
  }

  nextStep() {
    const currentSelectId = this.order[this.currentStep];

    for (const id of this.priorityOrder) {
      const node = this.nodes[id];

      if (id === currentSelectId) {
        if (node.cooldown > 0) { /* invalid select (upstream only logs it) */ }
        else node.cooldown = COOLDOWN[node.tier], node.level++;
      } else {
        if (node.cooldown > 0) node.cooldown--;
      }
    }

    this.checkState(currentSelectId);
    this.currentStep++;
  }

  prevStep() {
    if (this.currentStep == 1) {
      this.reset();
      return;
    }
    const currentSelectId = this.order[this.currentStep - 2];
    const revertId = this.order[this.currentStep - 1];

    for (const id of this.priorityOrder) {
      const node = this.nodes[id];

      if (id === revertId) {
        if (node.cooldown != COOLDOWN[node.tier]) { /* invalid select (upstream only logs it) */ }
        else node.cooldown = 0, node.level--;
      } else {
        if (node.cooldown > 0) {
          node.cooldown++;
        } else {
          const prevSelectId = this.order[this.currentStep - COOLDOWN[node.tier] - 1];
          if (prevSelectId === id)
            node.cooldown++;
        }
      }
    }

    this.checkState(currentSelectId);
    this.currentStep--;
  }

  stepToTarget(targetStep: number) {
    targetStep = Math.min(Math.max(targetStep, 0), this.order.length);
    if (targetStep - 0 < Math.abs(targetStep - this.currentStep)) {
      this.reset();
      while (this.currentStep < targetStep)
        this.nextStep();
    } else {
      while (this.currentStep < targetStep)
        this.nextStep();
      while (this.currentStep > targetStep)
        this.prevStep();
    }
  }

  getNextTalents() {
    return this.order.slice(this.currentStep, this.currentStep + NEXT_TALENTS_SHOWN);
  }
}

export class Calculator {
  classId: ClassId;
  priorityOrder: string[];
  assignedPriorityOrder: string[];
  disabledSet: Set<string>;
  meta: TalentMeta;
  steps: number;

  // gameplayplanner.com addition: `history` = talents already spent in the player's save, replayed before planning.
  constructor(classId: ClassId, priorityOrder: string[], assignedPriorityOrder: string[], disabledSet: Iterable<string>, steps = 0, history: string[] = []) {
    this.classId = classId;
    this.priorityOrder = deepcopy(priorityOrder);
    this.assignedPriorityOrder = deepcopy(assignedPriorityOrder);
    this.disabledSet = new Set(disabledSet);
    this.meta = new TalentMeta(classId, this.priorityOrder);
    for (const id of history) this.meta.calcPushOrder(id);
    this.steps = steps;
  }

  // The priority order lists every talent of the class (see parsePlan), so one of `ids` is always found.
  findFirstId(ids: string[]) {
    for (const id of this.assignedPriorityOrder)
      if (ids.includes(id))
        return id;
    throw new Error(`priority order has none of ${ids.join(", ")}`);
  }

  unlockMedium(selectId: string) {
    const tree = TALENT_TREE_DATA[this.classId];
    let branchIdx = 0;
    while (branchIdx < BRANCH_INDEXES.medium.length) {
      const ids = BRANCH_INDEXES.medium[branchIdx].map((idx) => tree.medium[idx]);
      if (ids.includes(selectId)) break;
      branchIdx++;
    }
    const ids = BRANCH_INDEXES.small[branchIdx]
              .map((idx) => tree.small[idx])
              .filter((id) => !this.meta.calcGetActived(id));
    if (ids.length == 0) {
      this.meta.calcPushOrder(selectId);
    } else {
      const id = this.findFirstId(ids);
      this.meta.calcPushOrder(id);
    }
  }

  unlockLarge(selectId: string) {
    const tree = TALENT_TREE_DATA[this.classId];
    const ids: string[] = [];
    for (const id of tree.medium)
      if (!this.meta.calcGetActived(id))
        ids.push(id);
    if (ids.length == 0) {
      this.meta.calcPushOrder(selectId);
    } else {
      const id = this.findFirstId(ids);
      if (this.meta.calcGetLocked(id))
        this.unlockMedium(id);
      else
        this.meta.calcPushOrder(id)
    }
  }

  step() {
    for (const id of this.assignedPriorityOrder) {
      if (this.disabledSet.has(id))
        continue;
      if (this.meta.calcGetReady(id)) {
        if (this.meta.calcGetLocked(id)) {
          if (this.meta.nodes[id].tier === "medium")
            this.unlockMedium(id);
          else if (this.meta.nodes[id].tier === "large")
            this.unlockLarge(id);
        } else {
          this.meta.calcPushOrder(id);
        }
        return true;
      }
    }
    return false;
  }

  calculate() {
    while (this.meta.order.length < this.steps) {
      if (!this.step())
        return null;
    }
    return this.meta;
  }

  validate() {
    const existed = new Set<string>();
    while (true) {
      if (!this.step())
        return false;
      const serialized = this.meta.calcGetSerialized();
      if (existed.has(serialized))
        break;
      existed.add(serialized);
    }
    const storedLevel: Record<Tier, number> = { small: MAX_TALENT_POINTS, medium: MAX_TALENT_POINTS, large: MAX_TALENT_POINTS };
    for (const id of this.priorityOrder) {
      const meta = this.meta.nodes[id];
      if (meta.level > storedLevel[meta.tier])
        return false;
      storedLevel[meta.tier] = meta.level;
    }
    return true;
  }
}

export function calculatePriority(classId: ClassId, priorityOrder: string[], disabled: Set<string>, points: number, history: string[] = []) {
    const assignedPriorityOrder = deepcopy(priorityOrder);
    // Upstream starts from an empty TalentMeta; with a save, from the save's talents (same thing when history is []).
    let bestMeta = new Calculator(classId, priorityOrder, assignedPriorityOrder, disabled, 0, history).meta;
    const firstIdx = [-1, -1, -1], tierMap: Record<Tier, number> = {"small": 0, "medium": 1, "large": 2};
    for (let i = 0; i < assignedPriorityOrder.length; i++) {
      const tierIdx = tierMap[tierOf(classId, assignedPriorityOrder[i])];
      if (firstIdx[tierIdx] == -1)
        firstIdx[tierIdx] = i;
    }
    const findBest = () => {
      const calculator = new Calculator(classId, priorityOrder, assignedPriorityOrder, disabled, points, history);
      const newMeta = calculator.calculate() ?? bestMeta;
      if (newMeta.isBetterOrder(bestMeta))
        bestMeta = newMeta;
    };
    const swapFirstTier = (leftTier: number, rightTier: number) => {
      const leftIdx = firstIdx[leftTier];
      const rightIdx = firstIdx[rightTier];
      if (leftIdx === -1 || rightIdx === -1) {
        return false;
      }
      [assignedPriorityOrder[leftIdx], assignedPriorityOrder[rightIdx]]
      = [assignedPriorityOrder[rightIdx], assignedPriorityOrder[leftIdx]];
      return true;
    }
    const execute = {
      validSwap: true,
      run(left: number, right: number) {
        if (this.validSwap) findBest();
        this.validSwap = swapFirstTier(left, right);
        return this;
      }
    };
    execute.run(0, 1).run(1, 2).run(0, 2)
            .run(0, 1).run(1, 2).run(0, 2);
    return bestMeta;
}

export function validatePriority(classId: ClassId, priorityOrder: string[], disabled: Iterable<string>) {
    const assignedPriorityOrder = deepcopy(priorityOrder);
    const firstIdx = [-1, -1, -1], tierMap: Record<Tier, number> = {"small": 0, "medium": 1, "large": 2};
    for (let i = 0; i < assignedPriorityOrder.length; i++) {
      const tierIdx = tierMap[tierOf(classId, assignedPriorityOrder[i])];
      if (firstIdx[tierIdx] == -1)
        firstIdx[tierIdx] = i;
    }
    const isValid = () => {
      const calculator = new Calculator(classId, priorityOrder, assignedPriorityOrder, disabled);
      return calculator.validate();
    };
    const swapFirstTier = (leftTier: number, rightTier: number) => {
      const leftIdx = firstIdx[leftTier];
      const rightIdx = firstIdx[rightTier];
      if (leftIdx === -1 || rightIdx === -1) {
        return false;
      }
      [assignedPriorityOrder[leftIdx], assignedPriorityOrder[rightIdx]]
      = [assignedPriorityOrder[rightIdx], assignedPriorityOrder[leftIdx]];
      return true;
    }
    const execute = {
      validPriority: false,
      validSwap: true,
      run(left: number, right: number) {
        if (this.validSwap && !this.validPriority)
          this.validPriority = isValid();
        this.validSwap = swapFirstTier(left, right);
        return this;
      }
    };
    execute.run(0, 1).run(1, 2).run(0, 2)
           .run(0, 1).run(1, 2).run(0, 2);
    return execute.validPriority;
}

/**
 * Upstream's "calculator:config-change" handler: the planned order for the current settings. In Adaptive mode
 * every small talent counts as enabled.
 */
export function planOrder(classId: ClassId, mode: PriorityMode, config: PriorityConfig, points: number, history: string[] = []) {
  const priorityOrder = config.priorityOrder;
  const disabled = new Set(config.disabledPriorityIds ?? []);
  if (mode === ADAPTIVE) {
    for (const id of priorityOrder) {
      if (tierOf(classId, id) !== "small")
        continue;
      if (disabled.has(id))
        disabled.delete(id);
    }
  }
  return calculatePriority(classId, priorityOrder, disabled, points, history).order;
}
