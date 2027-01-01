const { test, expect, chooseFrom, emptyState, fixedTime, readState } = require("./qa-fixture");

function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickOne(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

async function assertUiInvariants(page, contextLabel, serverErrors) {
  expect(serverErrors, `HTTP 5xx during ${contextLabel}`).toEqual([]);

  const result = await page.evaluate(() => {
    const html = document.documentElement;
    const isDark = html.dataset.theme === "dark";
    const overflow = html.scrollWidth > html.clientWidth;

    const navFits = [...document.querySelectorAll(".app-tabs a")].every((link) => {
      const style = getComputedStyle(link);
      if (link.hidden || style.display === "none" || style.visibility === "hidden") return true;
      const rect = link.getBoundingClientRect();
      return rect.width > 0 && rect.left >= -1 && rect.right <= window.innerWidth + 1;
    });

    const todayPanel = document.querySelector("#todayPanel");
    let todayBg = null;
    if (todayPanel && !todayPanel.closest("[hidden]")) {
      const match = getComputedStyle(todayPanel).backgroundColor.match(/\d+/g);
      if (match) todayBg = match.slice(0, 3).map(Number);
    }

    const openDialog = document.querySelector("dialog[open]");
    let dialogClipped = false;
    let footerClipped = false;
    let forbiddenLegacyButtons = [];
    if (openDialog) {
      const dRect = openDialog.getBoundingClientRect();
      dialogClipped = dRect.right > window.innerWidth + 2 || dRect.bottom > window.innerHeight + 2;
      const actions = openDialog.querySelector(".modal-actions, .practice-feedback-actions");
      if (actions && getComputedStyle(actions).display !== "none") {
        const aRect = actions.getBoundingClientRect();
        footerClipped = aRect.bottom > window.innerHeight + 2;
      }
      forbiddenLegacyButtons = [...openDialog.querySelectorAll("button")]
        .map((btn) => btn.textContent.trim())
        .filter((txt) => txt === "Fill editor" || txt === "Set 7d recall goal");
    }

    const reflectingVisible = Boolean(
      document.querySelector('[data-v2-state="reflecting"]:not([hidden])')
      && !document.querySelector("#dashboardView")?.hidden,
    );
    let reflectErrorHeight = 0;
    let emptyOutcomeGroupVisible = false;
    let feedbackHasBoxBorder = false;
    if (reflectingVisible) {
      const err = document.querySelector("#practiceV2Error");
      if (err && !err.textContent.trim()) {
        reflectErrorHeight = err.getBoundingClientRect().height;
      }
      const outcome = document.querySelector("#practiceV2OutcomeGroup");
      const anyVisibleOutcomeField = [...(outcome?.querySelectorAll(".practice-v2-fields > :not([hidden])") || [])]
        .some((el) => getComputedStyle(el).display !== "none");
      if (outcome && !outcome.hidden && !anyVisibleOutcomeField) {
        emptyOutcomeGroupVisible = true;
      }
      const fb = document.querySelector("#practiceV2PickFeedback");
      if (fb) {
        feedbackHasBoxBorder = Number.parseFloat(getComputedStyle(fb).borderRightWidth) > 0;
      }
    }

    return {
      isDark,
      overflow,
      navFits,
      todayBg,
      dialogClipped,
      footerClipped,
      forbiddenLegacyButtons,
      reflectingVisible,
      reflectErrorHeight,
      emptyOutcomeGroupVisible,
      feedbackHasBoxBorder,
    };
  });

  expect(result.overflow, `Horizontal overflow at ${contextLabel}`).toBe(false);
  expect(result.navFits, `Nav tabs clipped at ${contextLabel}`).toBe(true);
  expect(result.dialogClipped, `Open dialog overflowed viewport at ${contextLabel}`).toBe(false);
  expect(result.footerClipped, `Dialog footer clipped below viewport at ${contextLabel}`).toBe(false);
  expect(result.forbiddenLegacyButtons, `Legacy buttons present at ${contextLabel}`).toEqual([]);
  expect(result.reflectErrorHeight, `Empty reflect error took height at ${contextLabel}`).toBe(0);
  expect(result.emptyOutcomeGroupVisible, `Empty outcome group visible at ${contextLabel}`).toBe(false);
  expect(result.feedbackHasBoxBorder, `Pick feedback should be borderless at ${contextLabel}`).toBe(false);

  if (result.todayBg) {
    const [r, g, b] = result.todayBg;
    if (result.isDark) {
      expect(r < 70 && g < 85 && b < 75, `Expected dark #todayPanel bg at ${contextLabel}, got rgb(${r},${g},${b})`).toBe(true);
    } else {
      expect(r > 190 && g > 190 && b > 190, `Expected light #todayPanel bg at ${contextLabel}, got rgb(${r},${g},${b})`).toBe(true);
    }
  }
}

for (const policy of ["v3", "v4"]) {
  test.describe(policy, () => {
    test.use({ serverEnv: { FEATURE_RECOMMENDATION_V4: String(policy === "v4") } });
    test("UI chaos across practice, themes, viewports and modals", exercisePractice);
  });
}

async function exercisePractice({ page, request, qaOrigin }) {
  // Shared CI runners are ~3x slower than a laptop; 120s timed out there now and then.
  test.setTimeout(240_000);
  const rng = createRng(0x20261206);
  const consoleErrors = [];
  const serverErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("response", (res) => {
    if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
  });

  const viewports = [
    { name: "desktop", width: 1280, height: 800 },
    { name: "mobile", width: 390, height: 844 },
  ];
  const scopes = ["auto", "blind75", "neetcode150", "neetcode250", "all"];
  const grades = ["red", "yellow", "green"];
  const frictions = ["none", "implementation", "syntax-api", "edge-cases"];
  const assistances = ["hint", "solution", "editorial", "ai"];
  const blockers = ["no-start", "wrong-approach", "plan-steps", "implementation", "time"];
  const energies = ["", "fresh", "mid", "tired"];

  let simMs = fixedTime.getTime();
  let completedReps = 0;

  // Enable Leaderboard tab early so 5-tab nav & leaderboard are also stress-tested in chaos iterations
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.locator("#leaderboardTabToggle").check();
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await assertUiInvariants(page, "chaos-init", serverErrors);

  for (let step = 1; step <= 24; step += 1) {
    // Advance clock occasionally across days so review cooldowns and chart buckets populate naturally
    if (step % 4 === 0) {
      simMs += 26 * 3600_000;
      await page.clock.setFixedTime(new Date(simMs));
    }

    // Flip desktop <-> mobile and Light <-> Dark deterministically across chaos steps
    const vp = viewports[step % 2];
    await page.setViewportSize({ width: vp.width, height: vp.height });
    if (step % 3 === 0) {
      await page.locator("#themeShortcut").click();
    }

    const stepLabel = `step-${step}-${vp.name}`;
    await page.getByRole("link", { name: "Practice", exact: true }).click();

    // Refresh stale daily pick if date rolled forward
    const refreshBtn = page.locator("#practiceV2RefreshBtn");
    if (await refreshBtn.isVisible()) {
      await refreshBtn.click();
      await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
    }

    // Exercise Practice scope changes when Ready with no forced rotation lock
    if (rng() < 0.35 && await page.locator("#practiceV2Scope").isEnabled()) {
      await page.locator("#practiceV2Scope").selectOption(pickOne(rng, scopes));
      await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
      await assertUiInvariants(page, `${stepLabel}-scope`, serverErrors);
    }

    // Skip / Familiar / Restore loop
    if (rng() < 0.45 && await page.locator("#practiceV2ChangeBtn").isEnabled()) {
      await page.locator("#practiceV2ChangeBtn").click();
      const skipDialog = page.locator("#practiceV2SkipDialog");
      await expect(skipDialog).toBeVisible();
      await assertUiInvariants(page, `${stepLabel}-skip-open`, serverErrors);

      const familiarBox = skipDialog.locator("#practiceV2SkipFamiliarReason");
      const canMarkFamiliar = !(await familiarBox.isDisabled());
      if (canMarkFamiliar && rng() < 0.3) {
        await familiarBox.check();
      } else {
        await skipDialog.getByRole("checkbox", { name: "Wanted a different topic" }).check();
        if (rng() < 0.4) {
          await skipDialog.getByRole("checkbox", { name: "Other", exact: true }).check();
          await skipDialog.locator("#practiceV2SkipOtherInput").fill(`Chaos skip ${step}`);
        }
      }
      await skipDialog.getByLabel("Energy right now (optional)").selectOption(pickOne(rng, energies));
      await skipDialog.locator("#practiceV2SkipSubmitBtn").click();
      await expect(skipDialog).toBeHidden();
      await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
      await assertUiInvariants(page, `${stepLabel}-after-skip`, serverErrors);

      if (rng() < 0.4 && await page.locator("#practiceV2RestoreBtn").isVisible()) {
        await page.locator("#practiceV2RestoreBtn").click();
        await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
        await assertUiInvariants(page, `${stepLabel}-after-restore`, serverErrors);
      }
    }

    // Complete Practice rep across Ready -> Solve -> Rate -> Reflect -> Done (+ occasional Cancel/Back/Undo)
    const beginBtn = page.locator("#practiceV2BeginBtn");
    if (await beginBtn.isVisible() && await beginBtn.isEnabled()) {
      await beginBtn.click();
      // When the day changed and nothing redrew the card since, Begin asks for a refresh first.
      await expect(page.locator("#practiceV2FinishBtn, #practiceV2RefreshBtn").filter({ visible: true })).toHaveCount(1);
      if (await refreshBtn.isVisible()) {
        await expect(page.locator("#todayPanel")).toContainText("This is your previous pick.");
        await refreshBtn.click();
        await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
        await beginBtn.click();
      }
      await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
      await assertUiInvariants(page, `${stepLabel}-attempting`, serverErrors);

      if (rng() < 0.15) {
        await page.locator("#practiceV2CancelBtn").click();
        await expect(beginBtn).toBeVisible();
        await beginBtn.click();
        await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
      }

      simMs += (3 + Math.floor(rng() * 12)) * 60_000;
      await page.clock.setFixedTime(new Date(simMs));
      await page.locator("#practiceV2FinishBtn").click();
      await expect(page.locator("#practiceV2GradeTiming")).toBeVisible();
      await assertUiInvariants(page, `${stepLabel}-grading`, serverErrors);

      if (rng() < 0.15) {
        await page.locator("#practiceV2BackAttemptBtn").click();
        await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
        simMs += 60_000;
        await page.clock.setFixedTime(new Date(simMs));
        await page.locator("#practiceV2FinishBtn").click();
      }

      const grade = grades[step % grades.length];
      await page.locator(`[data-v2-grade="${grade}"]`).click();
      await page.locator("#practiceV2ContinueGradeBtn").click();
      await expect(page.locator("#practiceV2SaveBtn")).toBeVisible();
      await assertUiInvariants(page, `${stepLabel}-reflect-${grade}`, serverErrors);

      if (grade !== "green") {
        await chooseFrom(page, "#practiceV2Assistance", pickOne(rng, assistances));
        const blocker = pickOne(rng, blockers);
        // "Just slow" is only offered for a solve past the target.
        const isOffered = blocker !== "time" || await page.locator("#practiceV2Blocker .choice-row:not([hidden]) input[value=time]").count();
        await chooseFrom(page, "#practiceV2Blocker", isOffered ? blocker : "wrong-approach", ...(rng() < 0.5 ? ["plan-steps", "no-start"] : []));
      } else {
        await chooseFrom(page, "#practiceV2Friction", pickOne(rng, ["none", "hard-approach", "hard-steps", "hard-code"]));
        await page.locator("#practiceV2Slip").selectOption(pickOne(rng, frictions));
      }

      if (grade !== "red") {
        const chips = page.locator("#practiceV2LadderPicker .ladder-chip");
        const chipCount = await chips.count();
        if (chipCount > 1 && rng() < 0.75) {
          const targetIdx = Math.floor(rng() * chipCount);
          const chosen = chips.nth(targetIdx);
          await chosen.click();
          if (await page.locator("#practiceV2CustomApproachDetails").isVisible()) {
            await page.locator("#practiceV2ApproachTitle").fill(`Chaos approach ${step}`);
            await page.locator("#practiceV2ApproachTime").fill("O(n)");
            await page.locator("#practiceV2ApproachSpace").fill("O(1)");
            await page.locator("#practiceV2SolutionQuality").selectOption("expected");
          }
        } else {
          await page.locator("#practiceV2SolutionQuality").selectOption(pickOne(rng, ["expected", "suboptimal", "unknown"]));
        }

        if (await page.locator("#practiceV2SaveGoalBox").isVisible() && rng() < 0.5) {
          await page.locator("#practiceV2SaveGoalToggle").check();
        }
        if (await page.locator("#practiceV2GoalOutcomeField").isVisible()) {
          await page.locator("#practiceV2GoalOutcome").selectOption(
            grade === "green" && (await page.locator("#practiceV2SolutionQuality").inputValue()) !== "brute-force"
              ? "achieved"
              : "in-progress",
          );
        }
      }

      await page.locator("#practiceV2Complexity").selectOption(pickOne(rng, ["not-checked", "partial", "explained"]));
      if (rng() < 0.5) {
        await page.locator("#practiceV2Elapsed").fill(rng() < 0.3 ? "0.2" : "12.5");
      }
      await page.locator("#practiceV2Note").fill(`Chaos rep note ${step}`);
      await page.locator(`#practiceV2PickFeedback input[name="pickRating"][value="${pickOne(rng, ["good", "bad", ""])}"]`).check();
      if (await page.locator('#practiceV2PickFeedback fieldset[data-pick-reasons="good"]:not([hidden])').isVisible()) {
        await page.locator('#practiceV2PickFeedback [data-pick-reasons="good"] input[value="right-challenge"]').check();
      } else if (await page.locator('#practiceV2PickFeedback fieldset[data-pick-reasons="bad"]:not([hidden])').isVisible()) {
        await page.locator('#practiceV2PickFeedback [data-pick-reasons="bad"] input[value="too-hard"]').check();
      }
      await page.locator("#practiceV2PickEnergy").selectOption(pickOne(rng, energies));

      await page.locator("#practiceV2SaveBtn").click();
      await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
      await assertUiInvariants(page, `${stepLabel}-completed`, serverErrors);

      if (rng() < 0.2) {
        await page.locator("#practiceV2UndoBtn").click();
        await expect(page.locator("#practiceV2SaveBtn")).toBeVisible();
        await page.locator("#practiceV2SaveBtn").click();
        await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
      }
      completedReps += 1;

      await page.locator("#practiceV2NextBtn").click();
      await assertUiInvariants(page, `${stepLabel}-next-rep`, serverErrors);
    }

    // Periodically exercise Library, Edit Problem tabs, Backfill, Memory, Leaderboard & Settings
    if (step % 4 === 0) {
      await page.getByRole("link", { name: "Library", exact: true }).click();
      await assertUiInvariants(page, `${stepLabel}-library`, serverErrors);

      const editBtn = page.locator("#problemRows tr button[data-edit], #problemRows tr td:first-child button").first();
      if (await editBtn.isVisible()) {
        await editBtn.click();
        const details = page.locator("#problemDialog");
        await expect(details).toBeVisible();
        await assertUiInvariants(page, `${stepLabel}-dialog-problem`, serverErrors);

        await page.locator("#solutionTabBtn").click();
        await expect(page.locator("#solutionTabPanel")).toBeVisible();
        await assertUiInvariants(page, `${stepLabel}-dialog-approaches`, serverErrors);
        const loggedTargetConflict = await details.locator(".ledger-ladder-row")
          .filter({ has: details.locator(".ledger-logged-badge") })
          .locator('[data-dialog-set-goal-key]')
          .count();
        expect(loggedTargetConflict).toBe(0);
        const customBox = details.locator(".dialog-custom-approach-box");
        expect(await customBox.evaluate((el) => el.open)).toBe(false);
        if (step === 8) {
          await customBox.locator("summary").click();
          expect(await customBox.evaluate((el) => el.open)).toBe(true);
        }

        const targetBtn = details.locator('[data-dialog-set-goal-key]').first();
        if (await targetBtn.isVisible() && rng() < 0.5) {
          await targetBtn.click();
          await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
        }

        await page.locator("#historyTabBtn").click();
        await expect(page.locator("#historyTabPanel")).toBeVisible();
        await assertUiInvariants(page, `${stepLabel}-dialog-history`, serverErrors);

        if (step % 8 === 0) {
          await page.locator("#openBackfillBtn").click();
          const backfill = page.locator("#backfillDialog");
          await expect(backfill).toBeVisible();
          await assertUiInvariants(page, `${stepLabel}-backfill`, serverErrors);
          await page.locator("#backfillDate").fill(`2026-11-${String(10 + Math.floor(step / 2)).padStart(2, "0")}`);
          await page.locator("#backfillGrade").selectOption("green");
          await page.locator("#backfillElapsed").fill("0.4");
          await page.locator("#backfillSolutionQuality").selectOption("expected");
          await page.locator("#backfillSaveBtn").click();
          await expect(backfill).toBeHidden();
          await expect(details).toBeVisible();
        }

        await page.locator("#closeDialogBtn").click();
        await expect(details).toBeHidden();
      }

      await page.getByRole("link", { name: "Memory", exact: true }).click();
      await assertUiInvariants(page, `${stepLabel}-memory`, serverErrors);
      await page.locator('[data-memory-days="7"]').click();
      await page.locator('[data-memory-days="30"]').click();
      if (await page.locator("#memoryActivityBars button").first().isVisible()) {
        const lastBar = page.locator("#memoryActivityBars button").last();
        await lastBar.focus();
        await lastBar.press("ArrowLeft");
      }
      // Skills appear once five problems are graded.
      if (await page.locator("#viewAllTopicsBtn").isVisible()) {
        await page.locator("#viewAllTopicsBtn").click();
        await expect(page.locator("#attentionDialog")).toBeVisible();
        await expect(page.locator("#attentionTopicRows .attention-topic-row").first()).toContainText(/Score \d+/);
        await assertUiInvariants(page, `${stepLabel}-attention-dialog`, serverErrors);
        const closeAttention = step === 16 ? "#closeAttentionDialogFooterBtn" : "#closeAttentionDialogBtn";
        await page.locator(closeAttention).click();
        await expect(page.locator("#attentionDialog")).toBeHidden();
      }

      await page.getByRole("link", { name: "Leaderboard", exact: true }).click();
      await assertUiInvariants(page, `${stepLabel}-leaderboard-weekly`, serverErrors);
      await page.getByRole("button", { name: "Readiness", exact: true }).click();
      await assertUiInvariants(page, `${stepLabel}-leaderboard-readiness`, serverErrors);
      await page.getByRole("button", { name: "All time", exact: true }).click();
      await assertUiInvariants(page, `${stepLabel}-leaderboard-lifetime`, serverErrors);

      const info = page.locator("#leaderboardHead .leaderboard-info-btn").last();
      if (await info.isVisible()) {
        await info.click();
        await expect(info).toHaveAttribute("aria-expanded", "true");
        const tooltipBg = await info.evaluate((el) => {
          const m = getComputedStyle(el, "::after").backgroundColor.match(/\d+/g);
          return m ? m.slice(0, 3).map(Number) : [0, 0, 0];
        });
        expect(Math.max(...tooltipBg), "Leaderboard tooltip must stay dark with high contrast").toBeLessThan(80);
        await page.keyboard.press("Escape");
        await expect(info).toHaveAttribute("aria-expanded", "false");
        expect(await info.evaluate((el) => getComputedStyle(el, "::after").visibility)).toBe("hidden");
      }

      await page.getByRole("link", { name: "Settings", exact: true }).click();
      await assertUiInvariants(page, `${stepLabel}-settings`, serverErrors);
      const settingsAccentContent = await page.locator("#dataManagementView .data-panel").evaluate(
        (el) => getComputedStyle(el, "::before").content,
      );
      expect(settingsAccentContent).toBe("none");
    }
  }

  // Reload persistence & server state invariants
  await page.reload();
  await expect(page.getByRole("navigation", { name: "App sections" })).toBeVisible();
  await assertUiInvariants(page, "after-final-reload", serverErrors);
  const finalState = await readState(request, qaOrigin);
  expect(completedReps).toBeGreaterThanOrEqual(15);
  expect(finalState.problems.length).toBeGreaterThan(0);
  expect(finalState.problems.some((p) => (p.reviewHistory || []).length > 0)).toBe(true);
  expect(consoleErrors, "Unexpected browser console errors").toEqual([]);
  expect(serverErrors, "Unexpected 5xx responses").toEqual([]);
}
