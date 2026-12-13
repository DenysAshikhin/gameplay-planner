"use client";

import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type DragEvent, type RefObject } from "react";
import { useHydrated } from "@util/useHydrated";
import ReactGA from "react-ga4";
import "./talent_tree.css";
import { BRANCH_INDEXES, CLASS_IDS, MAX_TALENT_POINTS, NEXT_TALENTS_SHOWN, TALENT_TREE_DATA, STRICT, type TalentNode } from "./engine";
import { PlannerController, defaultSettings, detectLocale, isLocaleChoice, readStoredSettings } from "./controller";
import { readPlayerSave } from "./save";
import { TALENT_TREE_CREATOR, TALENT_TREE_ORIGINAL_URL, TALENT_TREE_SOURCE_URL } from "./credit";

// Analytics like the other planners; no ads on this page.
ReactGA.initialize([{ trackingId: "G-GGLPK02VH8" }]);

const IMG = "/images/talent_tree";

/** A talent's icon. The green/red frames show via CSS (on the tree: active/cooling; in the priority list: selected). */
function TalentIcon({ id, alt = "" }: { id: string; alt?: string }) {
  return (
    <span className="tt-icon">
      <img className="tt-base" src={`${IMG}/base.png`} alt="" aria-hidden="true" />
      <img className="tt-talent" src={`${IMG}/${id}.png`} alt={alt} aria-hidden={alt ? undefined : true} />
      <img className="tt-overlay green" src={`${IMG}/green.png`} alt="" aria-hidden="true" />
      <img className="tt-overlay red" src={`${IMG}/red.png`} alt="" aria-hidden="true" />
    </span>
  );
}

function TalentCard({ id, node }: { id: string; node: TalentNode }) {
  return (
    <div className={`tt-talent-card state-${node.state}`} data-talent-id={id} data-state={node.state}>
      <TalentIcon id={id} alt={id} />
      <span className="tt-talent-count">{`${node.level}/${node.cap}`}</span>
    </div>
  );
}

/**
 * The lines from the three medium brackets down to the root talent. Drawn from measured positions so they meet
 * the root exactly at any width: the middle branch runs into its top, the outer branches turn in to its sides.
 */
function TreeConnectors({ boardRef }: { boardRef: RefObject<HTMLDivElement | null> }) {
  const [paths, setPaths] = useState<string[]>([]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      // Same sizes the CSS draws the brackets with (--tt-line-* on .tt-tree-board).
      const style = getComputedStyle(board);
      const cssPx = (name: string) => parseFloat(style.getPropertyValue(name));
      const lineWidth = cssPx("--tt-line-width");
      const radius = cssPx("--tt-line-radius");
      const bracketBottom = cssPx("--tt-line-space") - cssPx("--tt-bracket-height");
      const origin = board.getBoundingClientRect();
      const left = origin.left + board.clientLeft;
      const top = origin.top + board.clientTop;
      const sections = [...board.querySelectorAll<HTMLElement>(".tt-branch-section.medium")];
      const icon = board.querySelector<HTMLElement>(".tt-root-lane .tt-icon");
      if (sections.length !== BRANCH_INDEXES.medium.length || !icon) return;
      const root = icon.getBoundingClientRect();
      const rootTop = root.top - top;
      const rootMid = root.top + root.height / 2 - top;
      const rootLeft = root.left - left;
      const rootRight = root.right - left;
      const rootCenter = root.left + root.width / 2 - left;
      // Each stem starts inside its medium bracket's bottom line, which sits bracketBottom above the section's bottom.
      const [l, m, r] = sections.map((section) => {
        const box = section.getBoundingClientRect();
        return { x: box.left + box.width / 2 - left, y: box.bottom - bracketBottom - lineWidth / 2 - top };
      });
      const middle = Math.abs(m.x - rootCenter) < 1
        ? `M ${m.x} ${m.y} V ${rootTop}`
        : `M ${m.x} ${m.y} V ${(m.y + rootTop) / 2} H ${rootCenter} V ${rootTop}`;
      setPaths([
        `M ${l.x} ${l.y} V ${rootMid - radius} Q ${l.x} ${rootMid} ${l.x + radius} ${rootMid} H ${rootLeft}`,
        middle,
        `M ${r.x} ${r.y} V ${rootMid - radius} Q ${r.x} ${rootMid} ${r.x - radius} ${rootMid} H ${rootRight}`,
      ]);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    return () => observer.disconnect();
  }, [boardRef]);

  return (
    <svg className="tt-tree-connectors" aria-hidden="true">
      {paths.map((d, index) => <path key={index} d={d} />)}
    </svg>
  );
}

/**
 * Talent Tree Planner by 913887524gsd, rebuilt in the site's style. All behaviour lives in PlannerController (a
 * port of the original app.js); this component only draws its state and forwards input to it.
 */
export default function TalentTreePlanner() {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  // The server (and the browser's first render, which must match it) draws a first visit's planner, so search
  // engines see the full page. Once hydrated, the planner restarts from the settings and save in localStorage.
  const hydrated = useHydrated();
  const c = useMemo(
    () =>
      hydrated
        ? new PlannerController(readStoredSettings(), detectLocale(), readPlayerSave(), rerender)
        : new PlannerController(defaultSettings(), "en", null, rerender),
    [hydrated],
  );
  // Drag state lives outside React state, like upstream's draggedIndex/dragPreviewIndex: drag events must see each
  // other's changes at once, not after a re-render.
  const dragRef = useRef<{ draggedIndex: number | null; dragPreviewIndex: number | null }>({ draggedIndex: null, dragPreviewIndex: null });
  const priorityListRef = useRef<HTMLDivElement>(null);
  const treeBoardRef = useRef<HTMLDivElement>(null);
  const pointsInputRef = useRef<HTMLInputElement>(null);
  const stepInputRef = useRef<HTMLInputElement>(null);
  const stepRangeRef = useRef<HTMLInputElement>(null);


  // Upstream's renderTalentStatus writes the inputs' values; typing only takes effect on their change event.
  useLayoutEffect(() => {
    if (pointsInputRef.current) pointsInputRef.current.value = String(c.points);
    if (stepInputRef.current) stepInputRef.current.value = String(c.currentStep);
    if (stepRangeRef.current) stepRangeRef.current.value = String(c.currentStep);
  }, [c, c.statusVersion]);

  // Native "change" events (on Enter, blur or the spinner), exactly like the original inputs.
  useEffect(() => {
    const points = pointsInputRef.current;
    const step = stepInputRef.current;
    if (!points || !step) return;
    const onPoints = () => c.setPoints(points.value);
    const onStep = () => c.jumpToStep(step.value);
    points.addEventListener("change", onPoints);
    step.addEventListener("change", onStep);
    return () => {
      points.removeEventListener("change", onPoints);
      step.removeEventListener("change", onStep);
    };
  }, [c]);

  const t = (key: string) => c.t(key);
  const priorityConfig = c.activePriorityConfig();
  const priorityOrder = priorityConfig.priorityOrder;
  const disabled = c.disabledPrioritySet();
  const selectedId = c.selectedPriorityId ?? priorityOrder[0];
  const meta = c.talentMeta;
  const tree = TALENT_TREE_DATA[c.selectedClass];

  // ---- drag to sort (upstream's priority drag handlers, acting on the rendered rows the same way) ----

  const priorityRows = () => [...(priorityListRef.current?.querySelectorAll<HTMLElement>(".tt-priority-row") ?? [])];

  const buildPriorityPreviewOrder = (order: string[], fromIndex: number, nextIndex: number) => {
    const previewOrder = [...order];
    const [moved] = previewOrder.splice(fromIndex, 1);
    nextIndex = Math.max(0, Math.min(nextIndex, previewOrder.length));
    previewOrder.splice(nextIndex, 0, moved);
    return { previewOrder, nextIndex };
  };

  // Upstream's list is one row, so it only compares the pointer's x with each icon's middle. Here the icons run down
  // two columns (1-8, then 9-16): the pointer is "before" an icon if it is in an earlier column, or in the same
  // column above the icon's middle. Same meaning as upstream's "left of the middle" in its single row.
  const isBefore = (rect: DOMRect, clientX: number, clientY: number) =>
    clientX < rect.left || (clientX < rect.right && clientY < rect.top + rect.height / 2);

  const resolvePriorityPreviewIndex = (clientX: number, clientY: number, draggedTalentId: string) => {
    const allRows = priorityRows();
    const draggedRow = allRows.find((row) => row.dataset.talentId === draggedTalentId);
    const rows = allRows
      .filter((row) => row.dataset.talentId !== draggedTalentId)
      .sort((leftRow, rightRow) => {
        const leftOrder = Number(leftRow.style.order || leftRow.dataset.index);
        const rightOrder = Number(rightRow.style.order || rightRow.dataset.index);
        return leftOrder - rightOrder;
      });

    let previewIndex = rows.length;
    for (let index = 0; index < rows.length; index++) {
      const rect = rows[index].getBoundingClientRect();
      if (isBefore(rect, clientX, clientY)) {
        previewIndex = index;
        break;
      }
    }

    const disabledStartIndex = rows.findIndex((row) => row.classList.contains("disabled"));
    const boundaryIndex = disabledStartIndex === -1 ? rows.length : disabledStartIndex;
    if (draggedRow?.classList.contains("disabled")) {
      return Math.max(boundaryIndex, previewIndex);
    } else {
      return Math.min(boundaryIndex, previewIndex);
    }
  };

  // Changes the badge's existing text node (React's own), so React keeps updating the node that is on screen.
  const setBadge = (row: HTMLElement, text: string) => {
    const node = row.querySelector(".tt-order-badge")?.firstChild;
    if (node) node.nodeValue = text;
  };

  const applyPriorityPreview = (previewOrder: string[], draggedTalentId: string) => {
    const positionMap = new Map(previewOrder.map((talentId, index) => [talentId, index]));
    for (const row of priorityRows()) {
      const position = positionMap.get(row.dataset.talentId ?? "") ?? 0;
      row.style.order = String(position);
      row.classList.toggle("dragging", row.dataset.talentId === draggedTalentId);
      setBadge(row, String(position + 1));
    }
  };

  const clearPriorityDragMarkers = () => {
    for (const row of priorityRows()) {
      row.classList.remove("dragging");
      row.style.order = "";
      setBadge(row, String(Number(row.dataset.index) + 1));
    }
  };

  const onDragStart = (event: DragEvent<HTMLButtonElement>) => {
    const row = event.currentTarget;
    dragRef.current.draggedIndex = Number(row.dataset.index);
    dragRef.current.dragPreviewIndex = Number(row.dataset.index);
    row.classList.add("dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", row.dataset.talentId ?? "");
  };

  const onDragEnd = () => {
    clearPriorityDragMarkers();
    dragRef.current.draggedIndex = null;
    dragRef.current.dragPreviewIndex = null;
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag.draggedIndex === null) {
      return;
    }
    event.preventDefault();
    const draggedTalentId = c.activePriorityConfig().priorityOrder[drag.draggedIndex];
    if (!draggedTalentId) {
      return;
    }
    const previewIndex = resolvePriorityPreviewIndex(event.clientX, event.clientY, draggedTalentId);
    if (drag.dragPreviewIndex === previewIndex) {
      return;
    }

    drag.dragPreviewIndex = previewIndex;
    const { previewOrder } = buildPriorityPreviewOrder(c.activePriorityConfig().priorityOrder, drag.draggedIndex, previewIndex);
    applyPriorityPreview(previewOrder, draggedTalentId);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const drag = dragRef.current;
    if (drag.draggedIndex === null) {
      return;
    }
    const draggedTalentId = c.activePriorityConfig().priorityOrder[drag.draggedIndex];
    const previewIndex = drag.dragPreviewIndex ?? resolvePriorityPreviewIndex(event.clientX, event.clientY, draggedTalentId);
    const { nextIndex } = buildPriorityPreviewOrder(c.activePriorityConfig().priorityOrder, drag.draggedIndex, previewIndex);

    clearPriorityDragMarkers();
    drag.dragPreviewIndex = null;
    c.reorderPriority(drag.draggedIndex, nextIndex);
  };

  const smallGroups = BRANCH_INDEXES.small.map((indexes) => indexes.map((index) => tree.small[index]));
  const mediumGroups = BRANCH_INDEXES.medium.map((indexes) => indexes.map((index) => tree.medium[index]));
  const largeId = tree.large[0];

  return (
    // data-settings: "default" as drawn by the server, "saved" once the planner runs on the browser's own settings.
    <div className="tt-page" data-settings={hydrated ? "saved" : "default"}>
      <div className="tt-shell" lang={c.locale}>
        {/* classes, in a column on the left */}
        <aside className="tt-panel tt-class-panel">
          <div className="tt-heading">
            <h2>{t("classSelector")}</h2>
          </div>
          <div className="tt-class-selector" id="classSelector">
            {CLASS_IDS.map((classId) => (
              <button
                key={classId}
                type="button"
                className={`tt-class-option${classId === c.selectedClass ? " active" : ""}`}
                data-class-id={classId}
                onClick={() => c.selectClass(classId)}
              >
                <img src={`${IMG}/${classId}.png`} alt={c.classLabel(classId)} />
                <span>{c.classLabel(classId)}</span>
              </button>
            ))}
          </div>
        </aside>

        <div className="tt-main">
        {/* title, with the creator's credit on the same line */}
        <header className="tt-panel tt-topbar">
          <div className="tt-title">
            <h1>{t("title")}</h1>
            <span className="tt-credit">
              by{" "}
              <a className="tt-credit-name" href={TALENT_TREE_SOURCE_URL} target="_blank" rel="noopener">
                {TALENT_TREE_CREATOR}
              </a>
              <span className="tt-credit-sep">·</span>
              <a href={TALENT_TREE_ORIGINAL_URL} target="_blank" rel="noopener">original site</a>
              <span className="tt-credit-sep">·</span>
              <a href={TALENT_TREE_SOURCE_URL} target="_blank" rel="noopener">source</a>
            </span>
          </div>
          <label className="tt-field">
            <span>{t("language")}</span>
            <select
              className="tt-select"
              id="languageSelect"
              value={c.localeChoice}
              onChange={(event) => {
                const choice = event.target.value;
                if (isLocaleChoice(choice)) c.setLocaleChoice(choice);
              }}
            >
              <option value="auto">{t("languageAuto")}</option>
              <option value="en">English</option>
              <option value="zh">简体中文</option>
            </select>
          </label>
        </header>

        {/* simulation */}
        <section className="tt-panel">
          {/* heading and "Start from" share one row */}
          <div className="tt-start-from">
            <h2 id="stageTitle">{`${t("stageTitlePrefix")} · ${c.classLabel(c.selectedClass)}`}</h2>
            <span>{t("startFrom")}</span>
            <div className="tt-toggle" role="radiogroup" id="startFromSwitch">
              {(["scratch", "save"] as const).map((from) => (
                <button
                  key={from}
                  type="button"
                  role="radio"
                  aria-checked={c.startFrom === from}
                  className={c.startFrom === from ? "active" : ""}
                  data-start-from={from}
                  disabled={from === "save" && !c.hasSave}
                  onClick={() => c.setStartFrom(from)}
                >
                  {t(from === "scratch" ? "startFromScratch" : "startFromSave")}
                </button>
              ))}
            </div>
            <p className="tt-save-note" id="saveNote">{c.saveNote()}</p>
          </div>

          <div className="tt-status">
            <label className="tt-stat">
              <span>{t("points")}</span>
              <input
                ref={pointsInputRef}
                className="tt-input"
                id="pointsInput"
                type="number"
                min="0"
                max={MAX_TALENT_POINTS}
                defaultValue={c.points}
              />
            </label>
            <div className="tt-stat">
              <span>{t("currentStep")}</span>
              <strong id="currentStepValue">{`${c.currentStep} / ${c.points}`}</strong>
            </div>
            <div className="tt-stage-controls">
              <div className="tt-control-actions">
                <button type="button" className="tt-btn danger" data-action="reset" onClick={() => c.goToStep(0)}>
                  {t("resetSim")}
                </button>
                <button type="button" className="tt-btn" data-action="prev" onClick={() => c.goToStep(c.currentStep - 1)}>
                  {t("prevStep")}
                </button>
                <button type="button" className="tt-btn primary" data-action="next" onClick={() => c.goToStep(c.currentStep + 1)}>
                  {t("nextStep")}
                </button>
                <button type="button" className="tt-btn primary" data-action="next10" onClick={() => c.goToStep(c.currentStep + NEXT_TALENTS_SHOWN)}>
                  {t("next10Steps")}
                </button>
              </div>
              <input
                ref={stepRangeRef}
                className="tt-step-range"
                id="stepRange"
                type="range"
                min="0"
                max={c.points}
                defaultValue={c.currentStep}
                aria-label={t("jumpToStep")}
                onInput={(event) => c.jumpToStep(event.currentTarget.value)}
              />
              <label className="tt-field">
                <span>{t("jumpToStep")}</span>
                <input
                  ref={stepInputRef}
                  className="tt-input"
                  id="stepInput"
                  type="number"
                  min="0"
                  max={c.points}
                  defaultValue={c.currentStep}
                />
              </label>
            </div>
          </div>

          <section className="tt-next-talents">
            <strong id="nextTalentsTitle">{t("nextTalentsTitle")}</strong>
            <div className="tt-next-talents-list" id="nextTalentsList">
              {meta.getNextTalents().map((talentId, index) => (
                <div key={index} className="tt-next-talent" data-talent-id={talentId}>
                  <TalentIcon id={talentId} />
                  <span className="tt-order-badge">{index + 1}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="tt-tree-board" id="treeBoard" ref={treeBoardRef}>
            <TreeConnectors boardRef={treeBoardRef} />
            <div className="tt-tree-layout">
              <div className="tt-tree-branches">
                {smallGroups.map((smallGroup, branchIndex) => (
                  <section key={branchIndex} className="tt-branch">
                    <div className="tt-branch-section small">
                      <div className="tt-node-row small">
                        {smallGroup.map((id) => <TalentCard key={id} id={id} node={meta.nodes[id]} />)}
                      </div>
                    </div>
                    <div className="tt-branch-section medium">
                      <div className="tt-node-row medium">
                        {mediumGroups[branchIndex].map((id) => <TalentCard key={id} id={id} node={meta.nodes[id]} />)}
                      </div>
                    </div>
                  </section>
                ))}
              </div>
              <div className="tt-root-wrap">
                <div className="tt-root-lane">
                  <TalentCard id={largeId} node={meta.nodes[largeId]} />
                </div>
              </div>
            </div>
          </div>
        </section>
        </div>

        {/* priority, in a column on the right: 1-8 down the left, 9-16 down the right */}
        <aside className="tt-panel tt-priority-panel">
          <div className="tt-priority-head">
            <h2>{t("priorityTitle")}</h2>
            <div className="tt-priority-mode">
              <div className="tt-toggle" role="radiogroup" id="priorityModeSwitch">
                {(["strict", "adaptive"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={c.priorityMode === mode}
                    className={c.priorityMode === mode ? "active" : ""}
                    data-priority-mode={mode}
                    onClick={() => c.setPriorityMode(mode)}
                  >
                    {t(mode === "strict" ? "priorityModeStrict" : "priorityModeAdaptive")}
                  </button>
                ))}
              </div>
              <p className="tt-hint-pill" id="priorityModeHint">
                {c.priorityMode === STRICT ? t("priorityHintStrict") : t("priorityHintAdaptive")}
              </p>
            </div>
          </div>

          <div className="tt-priority-list" id="priorityList" ref={priorityListRef} onDragOver={onDragOver} onDrop={onDrop}>
            {priorityOrder.map((talentId, index) => {
              const isSelected = talentId === c.selectedPriorityId;
              const isDisabled = disabled.has(talentId);
              return (
                <button
                  key={talentId}
                  type="button"
                  className={[
                    "tt-priority-row",
                    isSelected && "selected",
                    isDisabled && "disabled",
                  ].filter(Boolean).join(" ")}
                  data-talent-id={talentId}
                  data-index={index}
                  draggable
                  aria-label={`${talentId} ${index + 1}${isDisabled ? " off" : ""}`}
                  onClick={() => c.clickPriority(talentId)}
                  onDragStart={onDragStart}
                  onDragEnd={onDragEnd}
                >
                  <TalentIcon id={talentId} />
                  <span className="tt-order-badge">{index + 1}</span>
                  {isDisabled && <span className="tt-disabled-badge" aria-hidden="true">OFF</span>}
                </button>
              );
            })}
          </div>

          <div className="tt-priority-controls" id="priorityEditor">
            <div className="tt-priority-hints">
              <p>{t("dragHintDesktop")}</p>
              <p>{t("doubleClickHint")}</p>
            </div>
            <button type="button" className="tt-btn warning" id="priorityToggleButton" data-priority-action="toggle" onClick={() => c.toggleSelectedTalent()}>
              {disabled.has(selectedId) ? t("enableTalent") : t("disableTalent")}
            </button>
            <button type="button" className="tt-btn" data-priority-action="left" onClick={() => c.moveSelectedTalent(-1)}>
              {t("moveUp")}
            </button>
            <button type="button" className="tt-btn" data-priority-action="right" onClick={() => c.moveSelectedTalent(1)}>
              {t("moveDown")}
            </button>
            <button type="button" className="tt-btn danger" data-priority-action="reset" onClick={() => c.resetPriorityOrder()}>
              {t("resetPriority")}
            </button>
          </div>
        </aside>

      </div>

      {c.msgboxOpen && (
        <div className="tt-msgbox-backdrop" id="msgboxBackdrop">
          <div className="tt-msgbox" role="alertdialog" aria-labelledby="msgboxTitle">
            <h2 id="msgboxTitle">{t("msgboxTitle")}</h2>
            <p id="msgboxMessage">{t("criticalTalentMsg")}</p>
            <div className="tt-msgbox-actions">
              <button type="button" className="tt-btn primary" id="msgboxOkButton" autoFocus onClick={() => c.closeMsgbox()}>
                {t("msgboxOk")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
