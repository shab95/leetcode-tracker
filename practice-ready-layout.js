(function initializePracticeReadyLayout(root) {
  "use strict";

  let mounted = false;
  const byId = (id) => document.getElementById(id);

  function mount(readyState) {
    const tpl = byId("practiceReadyLayoutTemplate");
    if (!tpl) return;
    const layout = tpl.content.cloneNode(true);
    for (const slot of layout.querySelectorAll("slot[name]")) {
      const control = byId(slot.name);
      if (!control) {
        slot.remove();
        continue;
      }
      slot.replaceWith(control);
    }
    readyState.replaceChildren(layout);

    const title = byId("practiceV2ReadyTitle");
    if (title) {
      title.setAttribute("aria-level", "2");
      title.setAttribute("aria-live", "polite");
      title.setAttribute("aria-atomic", "true");
    }
    mounted = true;
  }

  function render({ phase, hasPick, refreshRequired = false, isGoalRep = false }) {
    const panel = byId("todayPanel");
    if (!panel) return;
    panel.classList.toggle("pick-ready", phase === "ready");
    if (phase !== "ready") return;

    const readyState = panel.querySelector('[data-v2-state="ready"]');
    if (!readyState) return;
    if (!mounted) mount(readyState);
    readyState.dataset.hasPick = String(hasPick);

    const beginBtn = byId("practiceV2BeginBtn");
    const changeBtn = byId("practiceV2ChangeBtn");
    const dismissGoalBtn = byId("practiceV2DismissGoalBtn");
    const evidenceEl = byId("practiceV2Evidence");
    const factsEl = readyState.querySelector(".pick-facts");
    const goalItem = byId("practiceV2GoalBadgeItem");
    const goalWrap = byId("practiceV2GoalBadgeWrap");
    if (beginBtn) beginBtn.hidden = refreshRequired || !hasPick;
    if (changeBtn) changeBtn.hidden = !hasPick;

    if (dismissGoalBtn) {
      dismissGoalBtn.hidden = !hasPick || !isGoalRep;
    }
    if (evidenceEl) evidenceEl.hidden = hasPick;
    if (factsEl) factsEl.hidden = !hasPick;
    if (goalItem && goalWrap) goalItem.hidden = goalWrap.hidden;

  }

  root.PracticeReadyLayout = Object.freeze({ render });
})(globalThis);
