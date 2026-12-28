(() => {
  "use strict";

  const preview = document.querySelector("[data-practice-preview]");
  if (preview) {
    const options = preview.querySelector("fieldset");
    const examples = preview.querySelectorAll("[data-practice-example]");
    const announcement = preview.querySelector("[data-practice-announcement]");

    options.addEventListener("change", (event) => {
      for (const example of examples) {
        example.hidden = example.dataset.practiceExample !== event.target.value;
        if (!example.hidden) {
          const title = example.querySelector("h2").textContent;
          const reason = example.querySelector(".welcome-pick-reason").textContent;
          announcement.textContent = `${title}. ${reason}`;
        }
      }
    });
    options.querySelector("input").checked = true;
    options.hidden = false;
  }

  const progress = document.querySelector("[data-practice-progress]");
  if (!progress) return;

  const chart = progress.querySelector(".practice-progress-chart");
  const slider = progress.querySelector("#practiceProgressWeek");
  const marker = progress.querySelector("[data-progress-marker]");
  const triedPoint = progress.querySelector("[data-progress-point-tried]");
  const soloPoint = progress.querySelector("[data-progress-point-solo]");
  const triedTotal = progress.querySelector("[data-progress-tried]");
  const soloTotal = progress.querySelector("[data-progress-solo]");
  const selectedWeek = progress.querySelector("[data-progress-week]");
  const insights = [...progress.querySelectorAll("[data-progress-insight]")];
  const weeklyInsight = progress.querySelector('[data-progress-insight="weekly"]');
  const [triedCounts, soloCounts] = [...chart.querySelectorAll("[data-progress-counts]")]
    .map((line) => line.dataset.progressCounts.split(" ").map(Number));
  const weeks = Number(slider.max);
  const maxProblems = triedCounts.at(-1);
  const { width, height } = chart.viewBox.baseVal;

  function setWeek(week) {
    const tried = triedCounts[week];
    const solo = soloCounts[week];
    const chartX = width * week / weeks;
    const triedY = height * (maxProblems - tried) / maxProblems;
    const soloY = height * (maxProblems - solo) / maxProblems;
    marker.setAttribute("transform", "translate(" + chartX + " 0)");
    triedPoint.setAttribute("transform", "translate(0 " + triedY + ")");
    soloPoint.setAttribute("transform", "translate(0 " + soloY + ")");
    triedTotal.textContent = tried;
    soloTotal.textContent = solo;
    selectedWeek.textContent = "Week " + week;
    const insight = [0, 4, 8].includes(week) ? String(week) : "weekly";
    if (insight === "weekly") {
      const newTitles = tried - triedCounts[week - 1];
      const newSolo = solo - soloCounts[week - 1];
      const titles = newTitles === 1 ? "new title" : "new titles";
      const solves = newSolo === 1 ? "solo solve" : "solo solves";
      weeklyInsight.textContent = newTitles + " " + titles + " tried and " + newSolo + " more " + solves + " recorded this week.";
    }
    for (const caption of insights) caption.hidden = caption.dataset.progressInsight !== insight;
    slider.value = week;
    slider.setAttribute("aria-valuetext", "Week " + week + ", " + tried + " distinct problems tried and " + solo + " solved on your own");
  }

  slider.addEventListener("input", () => setWeek(Number(slider.value)));
  chart.addEventListener("click", (event) => {
    const rect = chart.getBoundingClientRect();
    const fraction = (event.clientX - rect.left) / rect.width;
    setWeek(Math.max(0, Math.min(weeks, Math.round(weeks * fraction))));
    slider.focus({ preventScroll: true });
  });

  setWeek(Number(slider.value));
  slider.disabled = false;
  progress.setAttribute("data-progress-ready", "");
})();
