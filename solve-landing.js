(() => {
  "use strict";

  const lab = document.querySelector("[data-memory-lab]");
  if (!lab) return;

  const controls = lab.querySelector(".memory-days");
  const choices = [...controls.querySelectorAll("input")];
  const panels = [...lab.querySelectorAll("[data-lab-day]")];
  const chart = lab.querySelector(".memory-chart");
  const blockedCurve = chart.querySelector(".memory-blocked");
  const spacedCurve = chart.querySelector(".memory-spaced");
  const marker = lab.querySelector("[data-lab-marker]");
  const blocked = lab.querySelector("[data-lab-blocked]");
  const spaced = lab.querySelector("[data-lab-spaced]");
  const play = lab.querySelector("[data-lab-play]");
  const interval = 6500;
  const moveDuration = 850;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let selected = Math.max(0, choices.findIndex((choice) => choice.checked));
  let previewX = Number(choices[selected].dataset.x);
  let timer = 0;
  let frame = 0;

  function drawMarker(x, blockedY, spacedY) {
    previewX = Number(x);
    marker.setAttribute("transform", `translate(${x} 0)`);
    blocked.setAttribute("transform", `translate(0 ${blockedY})`);
    spaced.setAttribute("cy", spacedY);
  }

  function showStep(index) {
    selected = index;
    const choice = choices[index];
    const { x, blocked: blockedY, spaced: spacedY } = choice.dataset;
    choice.checked = true;
    drawMarker(x, blockedY, spacedY);
    for (const panel of panels) panel.hidden = panel.dataset.labDay !== choice.value;
  }

  function updatePlay() {
    const label = timer || frame ? "Pause" : selected === choices.length - 1 ? "Replay" : "Play";
    play.textContent = label;
    play.setAttribute("aria-label", `${label} timeline`);
  }

  function pause() {
    window.clearTimeout(timer);
    window.cancelAnimationFrame(frame);
    if (frame) showStep(selected);
    timer = 0;
    frame = 0;
    updatePlay();
  }

  function curveHeightAt(curve, length, x) {
    let left = 0;
    let right = length;
    for (let step = 0; step < 13; step += 1) {
      const middle = (left + right) / 2;
      if (curve.getPointAtLength(middle).x <= x) left = middle;
      else right = middle;
    }
    return curve.getPointAtLength(left).y;
  }

  function queueNext(delay = interval) {
    timer = window.setTimeout(() => {
      timer = 0;
      const next = selected + 1;
      const finish = () => {
        showStep(next);
        if (selected === choices.length - 1) pause();
        else queueNext(reducedMotion.matches ? interval : interval - moveDuration);
      };
      if (reducedMotion.matches) {
        finish();
        return;
      }
      const fromX = previewX;
      const toX = Number(choices[next].dataset.x);
      const blockedLength = blockedCurve.getTotalLength();
      const spacedLength = spacedCurve.getTotalLength();
      const began = window.performance.now();
      function move(now) {
        const progress = Math.max(0, Math.min(1, (now - began) / moveDuration));
        if (progress === 1) {
          frame = 0;
          finish();
          return;
        }
        const x = fromX + (toX - fromX) * progress;
        drawMarker(x, curveHeightAt(blockedCurve, blockedLength, x), curveHeightAt(spacedCurve, spacedLength, x));
        frame = window.requestAnimationFrame(move);
      }
      frame = window.requestAnimationFrame(move);
    }, delay);
    updatePlay();
  }

  for (const [index, choice] of choices.entries()) {
    choice.addEventListener("change", () => {
      showStep(index);
      pause();
    });
  }

  chart.addEventListener("click", (event) => {
    const rect = chart.getBoundingClientRect();
    const x = (event.clientX - rect.left) * chart.viewBox.baseVal.width / rect.width;
    let nearest = 0;
    for (let index = 1; index < choices.length; index += 1) {
      if (Math.abs(choices[index].dataset.x - x) < Math.abs(choices[nearest].dataset.x - x)) nearest = index;
    }
    showStep(nearest);
    pause();
    choices[nearest].focus({ preventScroll: true });
  });

  play.addEventListener("click", () => {
    if (timer || frame) {
      pause();
      return;
    }
    if (selected === choices.length - 1) showStep(0);
    queueNext();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && (timer || frame)) pause();
  });

  showStep(selected);
  updatePlay();
  controls.disabled = false;
  play.disabled = false;
  lab.setAttribute("data-lab-ready", "");
})();
