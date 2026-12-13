// The planner's state and actions, ported from upstream app.js (see engine.ts) without the DOM code: each method
// below is the upstream event handler or helper of the same name, in the same order of steps, so the planner
// behaves exactly like the original. React components only draw this state and call these methods.
// "gameplayplanner.com addition" marks the "Start from: My save" feature, which upstream does not have.
import {
  ADAPTIVE,
  CLASS_IDS,
  I18N,
  MAX_TALENT_POINTS,
  NEXT_TALENTS_SHOWN,
  PRIORITY_MODES,
  STRICT,
  TALENT_TREE_DATA,
  TIERS,
  TalentMeta,
  defaultPriorityConfig,
  planOrder,
  validatePriority,
  type ClassId,
  type Locale,
  type PriorityConfig,
  type PriorityMode,
} from "./engine";
import { readPlayerSave, type PlayerSave } from "./save";

// gameplayplanner.com additions: texts for the Start from switch and the vertical priority list (upstream's own
// texts are I18N in engine.ts).
const SITE_I18N: Record<Locale, Record<string, string>> = {
  en: {
    moveUp: "Move Up",
    moveDown: "Move Down",
    startFrom: "Start from",
    startFromScratch: "Empty tree",
    startFromSave: "My save",
    saveNoneNote: "Import your save on the Upload page to start from your own tree.",
    saveNote: "Your {class} tree from your save: {n} points spent. Step {n} is where you are now; the talents after it are what to get next.",
    saveEmptyNote: "Your save has no {class} talents yet, so this starts from an empty tree.",
    saveUnreadableNote: "Couldn't read your {class} talents from this save, so this starts from an empty tree.",
    planStuckNote: "Strict can't plan past step {n}: at some point every enabled talent is cooling down. Enable more talents or switch to Adaptive.",
  },
  zh: {
    moveUp: "上移",
    moveDown: "下移",
    startFrom: "起点",
    startFromScratch: "空白天赋树",
    startFromSave: "我的存档",
    saveNoneNote: "在上传页面导入存档后，即可从你自己的天赋树开始。",
    saveNote: "已从存档读取{class}天赋树：已投入 {n} 点。第 {n} 步是你当前的进度，之后的天赋就是接下来该点的。",
    saveEmptyNote: "存档中还没有{class}的天赋，因此从空白天赋树开始。",
    saveUnreadableNote: "无法从此存档读取{class}的天赋，因此从空白天赋树开始。",
    planStuckNote: "精确分配无法规划第 {n} 步之后的天赋：某一时刻所有已启用的天赋都在冷却中。请启用更多天赋，或切换到自动补全。",
  },
};

export const STORAGE_KEY = "talent-tree-ui:v2026.05.15";
const DOUBLE_CLICK_THRESHOLD = 350;

export const LOCALE_CHOICES = ["auto", "en", "zh"] as const;
export type LocaleChoice = (typeof LOCALE_CHOICES)[number];
export type StartFrom = "scratch" | "save";
/** "default": a first visit's planner, as the server draws it. "saved": the browser's stored settings and save. */
export type SettingsSource = "default" | "saved";
type Plan = {
  points: number;
  priorityMode: PriorityMode;
  priorities: Record<PriorityMode, PriorityConfig>;
  currentStep: number;
};
export type StoredSettings = {
  localeChoice: LocaleChoice;
  selectedClass: ClassId;
  plans: Partial<Record<ClassId, Plan>>;
  startFrom: StartFrom;
};

function deepcopy<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

export function isLocaleChoice(value: unknown): value is LocaleChoice {
  return LOCALE_CHOICES.some((choice) => choice === value);
}

function isClassId(value: unknown): value is ClassId {
  return CLASS_IDS.some((classId) => classId === value);
}

function isPriorityMode(value: unknown): value is PriorityMode {
  return PRIORITY_MODES.some((mode) => mode === value);
}

function newPlan(classId: ClassId): Plan {
  return {
    points: 12,
    priorityMode: ADAPTIVE,
    priorities: {
      strict: defaultPriorityConfig(classId, STRICT),
      adaptive: defaultPriorityConfig(classId, ADAPTIVE),
    },
    currentStep: 0,
  };
}

/** A stored priority config is used only if it lists each of the class's talents once (the planner relies on it). */
function parsePriorityConfig(classId: ClassId, raw: unknown): PriorityConfig | null {
  if (!isRecord(raw) || !isStringArray(raw.priorityOrder) || !isStringArray(raw.disabledPriorityIds)) return null;
  const talents = TIERS.flatMap((tier) => TALENT_TREE_DATA[classId][tier]);
  const order = raw.priorityOrder;
  const listsEachOnce = order.length === talents.length && talents.every((id) => order.includes(id));
  if (!listsEachOnce || !raw.disabledPriorityIds.every((id) => order.includes(id))) return null;
  return { priorityOrder: order, disabledPriorityIds: raw.disabledPriorityIds };
}

/**
 * A class's stored plan, with upstream's fallbacks (loadInitialState/applyPlanState) for anything missing or
 * invalid: 12 points, step 0, Adaptive, the default priorities.
 */
function parsePlan(classId: ClassId, raw: unknown): Plan {
  const plan = newPlan(classId);
  if (!isRecord(raw)) return plan;
  if (typeof raw.points === "number" && Number.isFinite(raw.points)) plan.points = raw.points;
  if (typeof raw.currentStep === "number" && Number.isFinite(raw.currentStep)) plan.currentStep = raw.currentStep;
  if (isPriorityMode(raw.priorityMode)) plan.priorityMode = raw.priorityMode;
  const priorities = raw.priorities;
  if (isRecord(priorities)) {
    for (const mode of PRIORITY_MODES) {
      plan.priorities[mode] = parsePriorityConfig(classId, priorities[mode]) ?? plan.priorities[mode];
    }
  }
  return plan;
}

/** The planner's settings in localStorage (upstream's format plus startFrom), or the defaults. Browser only. */
function readStoredSettings(): StoredSettings {
  let raw: unknown = null;
  try {
    raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
  } catch {
    raw = null;
  }
  return parseSettings(raw);
}

function parseSettings(raw: unknown): StoredSettings {
  const saved = isRecord(raw) ? raw : {};
  const storedPlans = isRecord(saved.plans) ? saved.plans : {};
  const plans: Partial<Record<ClassId, Plan>> = {};
  for (const classId of CLASS_IDS) plans[classId] = parsePlan(classId, storedPlans[classId]);
  return {
    localeChoice: isLocaleChoice(saved.localeChoice) ? saved.localeChoice : "auto",
    selectedClass: isClassId(saved.selectedClass) ? saved.selectedClass : "farmer",
    plans,
    startFrom: saved.startFrom === "save" ? "save" : "scratch",
  };
}

/** The browser's language, for the "Auto" language choice. Browser only. */
function detectLocale(): Locale {
  return navigator.language && navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
}

export class PlannerController {
  localeChoice: LocaleChoice = "auto";
  locale: Locale = "en";
  selectedClass: ClassId = "farmer";
  selectedPriorityId: string | null = null;
  priorityMode: PriorityMode = ADAPTIVE;
  points = 12;
  currentStep = 0;
  plans: Partial<Record<ClassId, Plan>> = {};
  talentMeta: TalentMeta;
  msgboxOpen = false;
  startFrom: StartFrom = "scratch"; // gameplayplanner.com addition
  /** Bumped wherever upstream re-renders the points/step inputs (renderTalentStatus), so they show the new values. */
  statusVersion = 0;
  /** Called after every change, so the page redraws. Not during construction: the first render draws that state. */
  private onChange: () => void = () => {};

  // State upstream keeps inside bindPriority().
  private lastToggledId: string | null = null;
  private lastSavedOrder: string[] | null = null;
  private lastClickTime = 0;

  private readonly save: PlayerSave | null;
  /** The language "Auto" stands for. */
  private readonly autoLocale: Locale;
  readonly settingsSource: SettingsSource;

  /**
   * A first visit's planner: default settings, English, no save. The server draws it (so search engines see the
   * whole planner), and so does the browser's first render, which must match the server's HTML.
   */
  static firstVisit(onChange: () => void) {
    return new PlannerController("default", parseSettings(null), "en", null, onChange);
  }

  /** The planner on the browser's stored settings, language and imported save. Browser only. */
  static fromBrowser(onChange: () => void) {
    return new PlannerController("saved", readStoredSettings(), detectLocale(), readPlayerSave(), onChange);
  }

  private constructor(
    settingsSource: SettingsSource,
    settings: StoredSettings,
    autoLocale: Locale,
    save: PlayerSave | null,
    onChange: () => void,
  ) {
    this.settingsSource = settingsSource;
    this.save = save;
    this.autoLocale = autoLocale;
    // Upstream start-up: loadInitialState(); bindControls(); installPublicApi(); renderAll(); emitConfigChange("init").
    // loadInitialState's applyPlanState replaces this placeholder at once.
    this.talentMeta = new TalentMeta(this.selectedClass, []);
    this.loadInitialState(settings);
    this.emitConfigChange();
    this.onChange = onChange;
  }

  get hasSave() {
    return this.save !== null;
  }

  t(key: string) {
    return I18N[this.locale][key] ?? I18N.en[key] ?? SITE_I18N[this.locale][key] ?? SITE_I18N.en[key] ?? key;
  }

  classLabel(classId: ClassId) {
    return this.t(`class_${classId}`);
  }

  activePlan() {
    return this.ensurePlan(this.selectedClass);
  }

  activePriorityConfig() {
    return this.activePlan().priorities[this.priorityMode];
  }

  disabledPrioritySet(config = this.activePriorityConfig()) {
    return new Set(config.disabledPriorityIds ?? []);
  }

  // gameplayplanner.com addition: the talents already spent in the player's save for this class, in order ([] when
  // starting from an empty tree or the save has none).
  saveHistory(classId: ClassId = this.selectedClass) {
    if (this.startFrom !== "save") return [];
    return this.save?.history(classId) ?? [];
  }

  // gameplayplanner.com addition: when starting from the save, show the tree as it is now. Switching to "My save"
  // also leaves room for the next 10 talents; otherwise only make sure the points cover what the save has spent.
  private alignToSave(roomForNext: boolean) {
    const spent = this.saveHistory().length;
    if (spent === 0) return;
    if (roomForNext || this.points < spent) {
      this.points = Math.min(Math.max(this.points, spent + NEXT_TALENTS_SHOWN), MAX_TALENT_POINTS);
    }
    this.currentStep = spent;
  }

  // ---- storage and plans ----

  private writeStorage() {
    const payload = {
      localeChoice: this.localeChoice,
      selectedClass: this.selectedClass,
      plans: this.plans,
      startFrom: this.startFrom, // gameplayplanner.com addition
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  private ensurePlan(classId: ClassId): Plan {
    const plan = this.plans[classId] ?? newPlan(classId);
    this.plans[classId] = plan;
    return plan;
  }

  private savePlan() {
    const plan = this.activePlan();
    plan.points = this.points;
    plan.currentStep = this.currentStep;
    plan.priorityMode = this.priorityMode;
    this.writeStorage();
  }

  private loadInitialState(saved: StoredSettings) {
    // Invalid or missing values already fell back like upstream's loadInitialState (see parseSettings).
    this.localeChoice = saved.localeChoice;
    this.locale = this.localeChoice === "auto" ? this.autoLocale : this.localeChoice;
    this.selectedClass = saved.selectedClass;
    this.plans = saved.plans;
    // gameplayplanner.com addition: "My save" only while the site has an imported save.
    this.startFrom = saved.startFrom === "save" && this.hasSave ? "save" : "scratch";

    this.applyPlanState();
  }

  private applyPlanState() {
    const plan = this.activePlan();
    this.points = plan.points;
    this.currentStep = plan.currentStep;
    this.priorityMode = plan.priorityMode;
    this.talentMeta = new TalentMeta(this.selectedClass, this.activePriorityConfig().priorityOrder);
    this.selectedPriorityId = this.activePriorityConfig().priorityOrder[0] ?? null;
    this.alignToSave(false); // gameplayplanner.com addition
  }

  // ---- rendering ----

  /** Redraws the page. `withStatus`: also rewrite the points/step inputs (upstream's renderAll/renderTalentStatus). */
  private render(withStatus = false) {
    if (withStatus) this.statusVersion++;
    this.onChange();
  }

  // Upstream's "calculator:config-change" and "calculator:step-change" handlers.
  private emitConfigChange() {
    const order = planOrder(this.selectedClass, this.priorityMode, this.activePriorityConfig(), this.points, this.saveHistory());
    this.talentMeta.loadOrder(order);
    this.talentMeta.stepToTarget(this.currentStep);
    this.render();
  }

  private emitStepChange() {
    this.talentMeta.stepToTarget(this.currentStep);
    this.render();
  }

  // ---- topbar and class selector ----

  setLocaleChoice(choice: LocaleChoice) {
    this.localeChoice = choice;
    this.locale = choice === "auto" ? this.autoLocale : choice;
    this.writeStorage();
    this.render(true);
  }

  selectClass(nextClass: ClassId) {
    if (nextClass === this.selectedClass) {
      return;
    }
    this.selectedClass = nextClass;
    this.applyPlanState();
    this.writeStorage();
    this.render(true);
    this.emitConfigChange();
  }

  // ---- priority (upstream bindPriority) ----

  private checkAndRender(resetToggle = true) {
    const priorityConfig = this.activePriorityConfig();
    const order = priorityConfig.priorityOrder;
    const disabled = this.disabledPrioritySet();
    const enabledTalents = order.filter((id) => !disabled.has(id));
    const disabledTalents = order.filter((id) => disabled.has(id));
    priorityConfig.priorityOrder = [...enabledTalents, ...disabledTalents];
    if (resetToggle) {
      this.lastToggledId = null;
      this.lastSavedOrder = null;
    }
    this.render();
  }

  reorderPriority(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) {
      return;
    }
    const priorityConfig = this.activePriorityConfig();
    const order = [...priorityConfig.priorityOrder];
    const [moved] = order.splice(fromIndex, 1);
    order.splice(toIndex, 0, moved);
    if (this.priorityMode === ADAPTIVE ||
        validatePriority(this.selectedClass, order, priorityConfig.disabledPriorityIds)) {
      priorityConfig.priorityOrder = order;
      this.selectedPriorityId = moved;
      this.savePlan();
      this.checkAndRender();
      this.emitConfigChange();
    } else {
      this.showMsgbox();
    }
  }

  togglePriorityTalent(talentId: string) {
    const priorityConfig = this.activePriorityConfig();
    const order = priorityConfig.priorityOrder;
    const disabled = this.disabledPrioritySet();
    if (disabled.has(talentId)) {
      disabled.delete(talentId);
      if (this.lastToggledId === talentId && this.lastSavedOrder) {
        priorityConfig.priorityOrder = this.lastSavedOrder;
      }
    } else if (order.includes(talentId)) {
      disabled.add(talentId);
      if (this.priorityMode === ADAPTIVE ||
          validatePriority(this.selectedClass, priorityConfig.priorityOrder, disabled)) {
        this.lastToggledId = talentId;
        this.lastSavedOrder = deepcopy(order);
      } else {
        disabled.delete(talentId);
        this.showMsgbox();
        return;
      }
    } else {
      return;
    }
    priorityConfig.disabledPriorityIds = priorityConfig.priorityOrder.filter((id) => disabled.has(id));
    this.savePlan();
    this.checkAndRender(false);
    this.emitConfigChange();
  }

  resetPriorityOrder() {
    const priorityConfig = this.activePriorityConfig();
    const defaults = defaultPriorityConfig(this.selectedClass, this.priorityMode);
    priorityConfig.priorityOrder = defaults.priorityOrder;
    priorityConfig.disabledPriorityIds = defaults.disabledPriorityIds;
    this.selectedPriorityId = priorityConfig.priorityOrder[0] ?? null;
    this.savePlan();
    this.checkAndRender();
    this.emitConfigChange();
  }

  /** A click on a priority icon: selects it; a second click within 350 ms enables/disables it. */
  clickPriority(talentId: string, currentTime = Date.now()) {
    if (currentTime - this.lastClickTime < DOUBLE_CLICK_THRESHOLD) {
      this.togglePriorityTalent(talentId);
      this.lastClickTime = 0;
    } else {
      this.selectedPriorityId = talentId;
      this.checkAndRender();
      this.lastClickTime = currentTime;
    }
  }

  private selectedOrFirstTalent() {
    return this.selectedPriorityId ?? this.activePriorityConfig().priorityOrder[0];
  }

  /** The Disable/Enable button: switches the selected talent off or on. */
  toggleSelectedTalent() {
    const selectedId = this.selectedOrFirstTalent();
    if (selectedId) this.togglePriorityTalent(selectedId);
  }

  /** Move Up / Move Down (upstream's Move Left / Move Right): one place earlier or later in the priority order. */
  moveSelectedTalent(offset: -1 | 1) {
    const selectedId = this.selectedOrFirstTalent();
    if (!selectedId) {
      return;
    }
    const order = this.activePriorityConfig().priorityOrder;
    const fromIndex = order.indexOf(selectedId);
    const clampedIndex = Math.max(0, Math.min(fromIndex + offset, order.length - 1));
    if (fromIndex < 0) {
      return;
    }
    this.reorderPriority(fromIndex, clampedIndex);
  }

  setPriorityMode(nextMode: PriorityMode) {
    if (!PRIORITY_MODES.includes(nextMode) || nextMode === this.priorityMode) {
      return;
    }
    this.lastSavedOrder = null;
    this.lastToggledId = null;
    this.priorityMode = nextMode;
    this.activePlan().priorityMode = nextMode;
    this.selectedPriorityId = this.activePriorityConfig().priorityOrder[0] ?? null;
    this.savePlan();
    this.render();
    this.emitConfigChange();
  }

  // ---- talent points and simulation (upstream bindTalentPointControls, bindSimulationControls) ----

  /** The talent points input's change event. */
  setPoints(value: string) {
    // gameplayplanner.com addition: when starting from the save, never fewer points than it has spent.
    const nextPoints = Math.min(Math.max(Number(value) || 0, this.saveHistory().length), MAX_TALENT_POINTS);
    this.points = nextPoints;
    this.currentStep = Math.min(this.currentStep, this.points);
    this.savePlan();
    this.render(true);
    this.emitConfigChange();
  }

  private syncStep(nextStep: number) {
    this.currentStep = Math.max(0, Math.min(nextStep, this.points));
    this.savePlan();
    this.render(true);
  }

  /** Reset / Previous / Next / Next 10 and the step inputs: go to a step (clamped to 0..points). */
  goToStep(step: number) {
    this.syncStep(step);
    this.emitStepChange();
  }

  /** The Jump to Step input's change event, or the slider's input event. */
  jumpToStep(value: string) {
    this.goToStep(Number(value) || 0);
  }

  // ---- notice ----

  private showMsgbox() {
    this.msgboxOpen = true;
    this.render();
  }

  closeMsgbox() {
    this.msgboxOpen = false;
    this.render();
  }

  // ---- gameplayplanner.com addition: Start from ----

  setStartFrom(next: StartFrom) {
    if (next === this.startFrom || (next === "save" && !this.hasSave)) return;
    this.startFrom = next;
    const saveClass = this.save?.currentClass;
    if (next === "save" && saveClass && saveClass !== this.selectedClass) {
      this.selectedClass = saveClass;
      this.applyPlanState();
    }
    if (next === "save") {
      this.alignToSave(true);
    } else {
      this.currentStep = 0;
    }
    this.savePlan();
    this.render(true);
    this.emitConfigChange();
  }

  /**
   * gameplayplanner.com addition: why the plan ends before the talent points do, or "". Strict's checks assume an
   * empty tree, so from a save every enabled talent can be cooling down at once; the planner then keeps only the
   * talents already spent (as upstream does when it gets stuck), and Next 10 would otherwise just be empty.
   */
  planWarning() {
    const planned = this.talentMeta.order.length;
    return planned < this.points ? this.t("planStuckNote").replaceAll("{n}", String(planned)) : "";
  }

  /** The note next to the Start from switch. */
  saveNote() {
    if (!this.save) return this.t("saveNoneNote");
    if (this.startFrom !== "save") return "";
    const history = this.save.history(this.selectedClass);
    const key = history === null ? "saveUnreadableNote" : history.length === 0 ? "saveEmptyNote" : "saveNote";
    return this.t(key)
      .replaceAll("{class}", this.classLabel(this.selectedClass))
      .replaceAll("{n}", String(history?.length ?? 0));
  }
}
