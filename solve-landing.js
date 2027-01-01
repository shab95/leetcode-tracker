(() => {
  "use strict";

  const landing = document.querySelector("#authView");
  const story = landing?.querySelector("[data-story]");
  if (!story) return;

  const find = (selector) => landing.querySelector(selector);
  const stage = find("[data-story-stage]");
  const canvas = find("[data-story-canvas]");
  const scenes = [...landing.querySelectorAll("[data-scene]")];
  const spaces = scenes.map((scene) => scene.parentElement);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");

  // One mark per day of the six months. The same marks are the dial, the frame around the editor,
  // the calendar and the problems in the graph.
  const MARKS = 182;
  const LEVELS = {
    beginner: ["Beginner", "10 to 30%"],
    intermediate: ["Intermediate", "40 to 60%"],
    expert: ["Expert", "70 to 90%"],
  };
  // More problems can be started than there are marks. The rest are drawn as plain dots.
  const ROWS = 2600;
  const PICKS = [
    ["Koko Eating Bananas", "You got stuck on this three weeks ago"],
    ["House Robber", "New to you"],
    ["Min Stack", "Your code had a bug yesterday"],
    ["Course Schedule", "You solved this two months ago"],
    ["Minimum Window Substring", "New to you"],
    ["3Sum", "You ran out of time three weeks ago"],
  ];
  // Shown as solved problems further down. They are written here so that section has its full height from the start.
  const HISTORY = [
    "Two Sum", "Asteroid Collision", "Maximum Frequency Stack", "Path with Minimum Effort", "Zigzag Conversion", "Top K Frequent Elements",
    "Course Schedule II", "LRU Cache", "Reconstruct Itinerary", "Trapping Rain Water", "Merge Two Sorted Lists", "Unique Paths",
    "Baseball Game", "Swim in Rising Water", "Compare Version Numbers", "Daily Temperatures", "Max Area of Island", "Pow(x, n)",
    "Combinations", "Move Zeroes", "Number of Islands", "Rotting Oranges", "First Missing Positive", "Valid Palindrome",
    "Valid Palindrome II", "Word Search", "Redundant Connection", "Design Twitter", "Sqrt(x)", "Majority Element", "Sort Colors",
    "Coin Change II", "Unique Paths II", "Reverse String", "Design HashSet", "Insert Interval", "Set Matrix Zeroes", "Merge K Sorted Lists",
    "Koko Eating Bananas", "Design HashMap", "Reverse Bits", "Course Schedule IV", "Counting Bits", "Defuse the Bomb",
  ];
  // Days until each return, as the picker schedules them for this kind of problem.
  const OUTCOMES = {
    clean: {
      stops: [[60, "2 months", "Koko again"], [180, "4 months later", "Another check"]],
      text: "Koko comes back in two months, then four months after that, then eight. In between, you work on other problems.",
    },
    bug: {
      stops: [[1, "Tomorrow", "Koko again"], [61, "2 months later", "Another check"]],
      text: "You already had the idea, so Koko can be back as soon as tomorrow. Once you solve it on your own, the next check is two months later.",
    },
    approach: {
      stops: [[21, "3 weeks", "Koko again"], [81, "2 months later", "Another check"]],
      text: "Koko comes back in about three weeks. Before then, Solve looks for a new problem on the same topic.",
    },
  };
  const TYPING = 2600, QUICK_TYPING = 1100, OPENING = 2400;
  // The story stays in place while the reader scrolls through it. All of this is in window heights: how long each
  // scene stays, how long a change between two takes, how much everything keeps moving per height scrolled, and how
  // long the last scene takes to pick up the speed of the page again.
  const STAYS = [0.1, 0.7, 0.7, 0.65], SWAP = 0.5, DRIFT = 0.1, TRAVEL = 0.1, LEAVE = 0.3;
  const STARTS = STAYS.map((_, scene) => STAYS.slice(0, scene).reduce((sum, stay) => sum + stay + SWAP, 0));
  const LENGTH = STARTS[3] + STAYS[3];
  // Where each scene sits exactly as it is laid out. Before that it is a little lower, after that a little higher.
  const MIDDLES = [0, STARTS[1] + STAYS[1] / 2, STARTS[2] + STAYS[2] / 2, STARTS[3] + 0.2];
  // How far the last scene has moved up when the story ends. The next section closes that gap.
  const TUCK = DRIFT * (LENGTH - MIDDLES[3]) + LEAVE * (1 - DRIFT) / 2;
  // A change plays by itself in this many milliseconds. Scrolling on pushes it along, so it never falls behind.
  const CHANGE = 1000;

  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const mix = (from, to, amount) => from + (to - from) * amount;
  const ease = (value) => (value < 0.5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2);
  const span = (value, from, to) => clamp((value - from) / (to - from));
  const wrap = (value) => ((value + MARKS / 2) % MARKS + MARKS) % MARKS - MARKS / 2;
  // Marks leave one after another, slightly out of step.
  const scatter = Array.from({ length: MARKS }, (_, index) => 0.85 * index / MARKS + 0.15 * (index * 67 % MARKS) / MARKS);

  let pen = canvas.getContext("2d");
  let data, colors, view, rows, live = false;
  // How far the reader has scrolled into the story, in window heights. From that: how far each scene sits below the
  // top of the stage, how much of its stay has passed, and the scene as one number (1.5 is halfway from the second
  // to the third).
  let reached = 0, below = [0, 0, 0, 0], paused = [0, 0, 0, 0], position = 0;
  // What is shown. It runs ahead of the scroll once a change has begun, and turns back only when the
  // reader does (heading is 1 on the way down and -1 on the way up, turned is where that was last clear).
  let drawn = 0, heading = 1, turned = 0;
  let frame = 0, lastTime = 0, awakeUntil = 0, visible = false;
  let slots = [], dial = { at: 0, from: 0, to: 0, start: 0, length: 0 }, pickIndex = 0, autoLeft = PICKS.length, nextAuto = 0, drag = null;
  let outcome = "clean", outcomeStart = 0, sceneStart = 0, landedAt = 0, graphStart = 0, place = null;
  let pace = 21, level = "intermediate", plan, paceStart = 0, range = [0, 0], shownRange = [0, 0], tall = 0;
  const rowX = new Float32Array(ROWS), rowUp = new Float32Array(ROWS);

  const tallest = () => Math.max(24, plan.range[1].at(-1)) * 1.06;
  function showRange(next) {
    shownRange = next;
    find("[data-pace-low]").textContent = next[0].toLocaleString("en-US");
    find("[data-pace-high]").textContent = next[1].toLocaleString("en-US");
  }
  function readColors(element) {
    const style = getComputedStyle(element);
    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const read = (name) => {
      probe.fillStyle = style.getPropertyValue(name).trim();
      probe.fillRect(0, 0, 1, 1);
      return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    return { ink: read("--ink-1"), soft: read("--ink-2"), tick: read("--tick"), rule: read("--rule"), page: read("--page"), solved: read("--solved"), missed: read("--missed"), font: style.fontFamily };
  }
  const paint = (color, alpha = 1) => `rgba(${color[0] | 0},${color[1] | 0},${color[2] | 0},${alpha})`;
  const blend = (from, to, amount) => from.map((value, index) => mix(value, to[index], amount));

  function measure() {
    const width = stage.clientWidth;
    const height = scenes[0].clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(stage.clientHeight * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    const narrow = width <= 860;
    const gutter = parseFloat(getComputedStyle(scenes[0]).paddingLeft);
    const editor = find("[data-mock-editor]");
    const box = { x: editor.offsetLeft, y: editor.offsetTop, w: editor.offsetWidth, h: editor.offsetHeight };
    const side = find(".pace-side");
    const result = find("[data-outcome-result]");
    const fine = find(".pace-fine");
    const heading = scenes[3].querySelector(".scene-copy");
    const copyEnd = scenes[0].querySelector(".scene-copy").offsetTop + scenes[0].querySelector(".scene-copy").offsetHeight;
    const radius = narrow ? Math.max(width * 1.9, 720) : Math.max(width * 0.7, 760);
    const ringX = narrow ? gutter + 12 : width * 0.56;
    const ringY = narrow ? Math.min(height - 128, mix(copyEnd, height, 0.44)) : height * 0.49;
    view = {
      width, height, narrow, gutter, box, radius, ringX, ringY,
      titleSize: narrow ? 26 : clamp(width * 0.0285, 28, 46),
      reach: narrow ? ringY - copyEnd - 14 : height * 0.54,
      ruleY: result.offsetTop - (narrow ? 124 : 110),
      baseY: fine.offsetTop - (narrow ? 32 : 44),
      label: narrow ? 13 : clamp(width / 105, 13, 19),
      chartTop: Math.max(heading.offsetTop + heading.offsetHeight, side.offsetTop + side.offsetHeight) + (narrow ? 18 : 30),
    };
    const returnCopy = scenes[2].querySelector(".scene-copy");
    view.hopLimit = view.ruleY - returnCopy.offsetTop - returnCopy.offsetHeight - 44;
    const title = find("[data-mock-title]");
    const titleBox = title.getBoundingClientRect(), editorBox = editor.getBoundingClientRect();
    view.barTitle = { x: box.x + titleBox.left - editorBox.left, y: box.y + titleBox.top - editorBox.top + titleBox.height / 2, size: parseFloat(getComputedStyle(title).fontSize) };
    story.style.setProperty("--dial-x", ringX + 36);
    story.style.setProperty("--dial-y", ringY + view.titleSize * 0.2);
    wake();
    // On a short window or with very large text the scenes would not fit, so they stack instead.
    const code = find("[data-mock-code]");
    const solveCopy = scenes[1].querySelector(".scene-copy");
    const frameFits = !narrow || (box.y - frameGap() - 4 >= solveCopy.offsetTop + solveCopy.offsetHeight && box.y + box.h + frameGap() + 4 <= height);
    return frameFits && height >= 540 && view.reach > 70 && ringY + 128 <= height && view.hopLimit > 34 && view.baseY - view.chartTop > (narrow ? 150 : 190) &&
      copyEnd < height - 16 && box.y + box.h < height && code.scrollWidth <= code.clientWidth + 1 &&
      box.y >= 64 && parseFloat(getComputedStyle(document.documentElement).fontSize) < 24;
  }
  // Scenes that fit the window play on one stage. With reduced motion they follow each other down the page.
  function shape() {
    story.classList.add("is-live");
    story.classList.toggle("is-pinned", !still.matches);
    live = measure();
    if (!live) story.classList.remove("is-live", "is-pinned");
    if (live) jumpHere();
    else for (const scene of scenes) { scene.style.transform = ""; scene.style.removeProperty("--shown"); }
  }
  // Shows what belongs to this scroll position at once.
  function jumpHere() {
    drawn = readScroll();
    if (!still.matches) drawn = position;
    turned = reached;
    readScroll();
    placeScenes();
  }
  function layout() {
    const wasLive = live;
    shape();
    if (live) {
      settleRows();
      if (!wasLive) {
        landedAt = graphStart = 0;
      }
      wake();
    } else {
      for (const item of [find("[data-dial-pick]"), find("[data-mock-title]")]) item.removeAttribute("style");
      find("[data-flying-title]").hidden = true;
      showRange(range);
      updateEditor(1, 1);
    }
    measureClose();
  }
  // Where the reader is, in terms that survive a change of size.
  function notePlace() {
    const bounds = story.getBoundingClientRect();
    if (bounds.top > -20) place = null;
    else if (bounds.bottom < window.innerHeight * 0.6) place = { after: bounds.bottom };
    else if (live) place = { at: -bounds.top / (story.offsetHeight - scenes[0].offsetHeight), scene: readScroll() };
    else place = { scene: Math.max(0, scenes.findLastIndex((scene) => scene.getBoundingClientRect().top < window.innerHeight * 0.4)) };
  }
  function returnToPlace(kept) {
    if (!kept) return;
    let top;
    if (kept.after !== undefined) top = story.offsetTop + story.offsetHeight - kept.after;
    else if (live) top = kept.at === undefined ? sceneTop(kept.scene) : story.offsetTop + kept.at * (story.offsetHeight - scenes[0].offsetHeight);
    else top = window.scrollY + scenes[kept.scene].getBoundingClientRect().top - 72;
    if (Math.abs(top - window.scrollY) > 2) window.scrollTo({ top, behavior: "instant" });
    if (live) jumpHere();
  }
  function settleRows() {
    tall = tallest();
    rows.forEach((row, index) => { rowX[index] = dayX(Math.abs(row[1]) - 1); rowUp[index] = 1; });
  }

  /* The dial */

  function buildSlots() {
    const picked = new Set(PICKS.map(([title]) => title));
    const others = data.titles.filter(([title]) => !picked.has(title)).slice(0, 167); // A prime, so the steps below visit every title.
    PICKS.forEach(([title], index) => { slots[index * 11] = data.titles.find((item) => item[0] === title); });
    // There are fewer titles than marks. Filling from the far side keeps the few repeats away from the start.
    let used = 0;
    for (let step = 0; step < MARKS; step += 1) {
      const slot = (step + 90) % MARKS;
      if (!slots[slot]) slots[slot] = others[used++ * 64 % others.length];
    }
  }
  const dialOffset = (distance) => {
    const near = clamp(Math.abs(distance));
    return distance * (view.narrow ? 25 : 31) + (distance > 0 ? near * (view.gap ?? (view.narrow ? 146 : 106)) : -near * 24);
  };
  function spinTo(slot, length) {
    const now = performance.now();
    dial = { at: dial.at, from: dial.at, to: dial.at + wrap(slot - dial.at), start: now, length: still.matches ? 0 : length };
    showPick(((slot % MARKS) + MARKS) % MARKS);
    wake(length + 100);
  }
  function showPick(slot) {
    const holder = find("[data-dial-pick]");
    const pick = PICKS[slot / 11];
    holder.setAttribute("data-spinning", "");
    window.clearTimeout(showPick.timer);
    showPick.timer = window.setTimeout(() => {
      const [title, level] = slots[slot];
      find("[data-dial-title]").textContent = title;
      find("[data-dial-difficulty]").textContent = { E: "Easy", M: "Medium", H: "Hard" }[level];
      find("[data-dial-reason]").textContent = pick && pick[0] === title ? pick[1] : "New to you";
      holder.removeAttribute("data-spinning");
    }, still.matches ? 0 : Math.max(180, dial.length * 0.72));
  }
  // The rest of the story follows Koko, so the dial returns to it on the way out.
  function returnToKoko() {
    pickIndex = 0;
    autoLeft = 0;
    if (wrap(dial.to)) spinTo(0, 450);
  }
  function nextPick(length = 1500) {
    pickIndex = (pickIndex + 1) % PICKS.length;
    spinTo(pickIndex * 11, length);
  }
  function slotAt(y) {
    let best = 0;
    for (let step = -20; step <= 20; step += 1) {
      if (Math.abs(dialOffset(step) - (y - view.ringY)) < Math.abs(dialOffset(best) - (y - view.ringY))) best = step;
    }
    return Math.round(dial.at) + best;
  }

  // One scene's words leave before the next scene's arrive, so they never cross.
  const presence = (scene) => (still.matches ? 1 : clamp((drawn > scene ? 0.44 - (drawn - scene) : 0.56 - (scene - drawn)) / 0.24));

  /* Where every mark belongs in each scene: x, y, angle, length, width, color, alpha */

  function dialMark(index) {
    const actual = wrap(index - dial.at);
    // Marks on the far side wait between the visible ones, ready for the next scene.
    const hidden = Math.abs(actual) > 13;
    const distance = hidden ? actual % 13 : actual;
    const turn = dialOffset(distance) / view.radius;
    const near = hidden ? 0 : 1 - clamp(Math.abs(distance));
    const long = index % 5 === 0 ? 15 : 9;
    const length = mix(long, 30, near);
    const reach = view.radius - length / 2 + 6;
    return [view.ringX + view.radius - Math.cos(turn) * reach, view.ringY + Math.sin(turn) * reach, -turn, length, mix(1.4, 3, near),
      blend(colors.tick, colors.solved, near), hidden ? 0 : clamp(1.3 - Math.abs(Math.sin(turn) * view.radius) / view.reach)];
  }
  // Slots around the frame, handed out from left to right, so the frame drops onto the calendar like a curtain.
  let frameSlots = [], frameFor = "";
  function frameMark(index, judged) {
    const key = `${view.box.x},${view.box.y},${view.box.w},${view.box.h}`;
    if (frameFor !== key) {
      frameFor = key;
      frameSlots = Array.from({ length: MARKS }, (_, slot) => frameSlot(slot)).sort((a, b) => a[0] - b[0]);
    }
    const passed = clamp(judged * (MARKS + 8) - index, 0, 8) / 8;
    return [...frameSlots[index], mix(5, 9, passed), 1.5, blend(colors.tick, colors.solved, passed), 1];
  }
  const frameGap = () => (view.narrow ? 11 : 17);
  function frameSlot(index) {
    const gap = frameGap();
    const corner = 22;
    const { x, y, w, h } = { x: view.box.x - gap, y: view.box.y - gap, w: view.box.w + gap * 2, h: view.box.h + gap * 2 };
    const across = w - corner * 2, down = h - corner * 2, bend = Math.PI * corner / 2;
    let at = (index + 0.5) / MARKS * (2 * across + 2 * down + 4 * bend);
    const sides = [[x + corner, y, 1, 0, across, -90], [x + w, y + corner, 0, 1, down, 0], [x + w - corner, y + h, -1, 0, across, 90], [x, y + h - corner, 0, -1, down, 180]];
    const middles = [[x + w - corner, y + corner], [x + w - corner, y + h - corner], [x + corner, y + h - corner], [x + corner, y + corner]];
    let place = [x, y, 0];
    for (let side = 0; side < 4; side += 1) {
      const [startX, startY, stepX, stepY, length, angle] = sides[side];
      if (at <= length) { place = [startX + stepX * at, startY + stepY * at, angle * Math.PI / 180]; break; }
      at -= length;
      if (at <= bend) {
        const angleNow = (angle + 90 * at / bend) * Math.PI / 180;
        place = [middles[side][0] + Math.cos(angleNow) * corner, middles[side][1] + Math.sin(angleNow) * corner, angleNow];
        break;
      }
      at -= bend;
    }
    return place;
  }
  const dayX = (day) => mix(view.gutter, view.width - view.gutter, day / (MARKS - 1));
  function dayMark(index) {
    const length = index % 7 === 0 ? 15 : 7;
    return [dayX(index), view.ruleY, Math.PI / 2, length, view.narrow ? 0.8 : 1.4, colors.tick, 1];
  }
  const rowY = (row) => mix(view.baseY - 11, view.chartTop, (row + 1) / tall);
  const rowSize = () => (view.narrow ? 3.6 : clamp((view.baseY - view.chartTop) / 70, 5, 7.5));
  function rowMark(index, grown) {
    const row = rows[index];
    const reached = row && Math.abs(row[1]) <= grown ? 1 : 0;
    const up = clamp(rowUp[index]) * reached;
    const spare = row ? 0 : span(grown, 60, 170);
    const size = rowSize();
    return [mix(dayX(index), rowX[index], up), mix(view.baseY, rowY(index), up), Math.PI / 2, mix(index % 7 === 0 ? 10 : 5, 0.01, up), mix(view.narrow ? 0.8 : 1.2, size, up),
      up ? blend(colors.tick, row[1] > 0 ? colors.solved : colors.missed, up) : colors.tick, 1 - spare];
  }

  /* Drawing */

  // The picked title travels from the dial into the editor's title bar.
  function movePickedTitle(along) {
    const title = find("[data-flying-title]");
    title.hidden = along === null;
    if (along === null) return;
    const moved = ease(clamp(along));
    const { barTitle } = view;
    title.style.fontSize = `${view.titleSize}px`;
    title.style.transform = `translate(${mix(view.ringX + 36, barTitle.x, moved)}px, ${mix(view.ringY + below[0] - below[1], barTitle.y, moved)}px) scale(${mix(1, barTitle.size / view.titleSize, moved)}) translateY(-50%)`;
  }
  function drawTitles(alpha, withPicked) {
    pen.textBaseline = "middle";
    pen.textAlign = "left";
    const middle = Math.round(dial.at);
    for (let step = -26; step <= 26; step += 1) {
      const index = middle + step;
      const distance = index - dial.at;
      const turn = dialOffset(distance) / view.radius;
      const near = 1 - clamp(Math.abs(distance));
      if (Math.abs(turn) > 1.2 || (near === 1 && !withPicked)) continue;
      const fade = clamp(1.12 - (Math.abs(Math.sin(turn) * view.radius) / view.reach) ** 1.6);
      if (!fade) continue;
      const reach = view.radius - 36;
      pen.save();
      pen.translate(view.ringX + view.radius - Math.cos(turn) * reach, view.ringY + Math.sin(turn) * reach);
      pen.rotate(-turn);
      pen.font = `${Math.round(mix(480, 560, near))} ${mix(view.narrow ? 15 : 17, view.titleSize, near)}px ${colors.font}`;
      pen.letterSpacing = `${mix(-0.1, -view.titleSize * 0.033, near)}px`;
      pen.fillStyle = paint(blend(colors.soft, colors.ink, near), alpha * mix(fade * 0.8, 1, near));
      pen.fillText(slots[((index % MARKS) + MARKS) % MARKS][0], 0, 0);
      pen.restore();
    }
    pen.letterSpacing = "0px";
  }
  function drawMinorTicks(alpha) {
    pen.lineWidth = 1;
    for (let step = -26 * 5; step <= 26 * 5; step += 1) {
      if (step % 5 === 0) continue;
      const turn = dialOffset(Math.round(dial.at) + step / 5 - dial.at) / view.radius;
      const fade = clamp(1.2 - Math.abs(Math.sin(turn) * view.radius) / view.reach);
      if (!fade || Math.abs(turn) > 1.2) continue;
      pen.beginPath();
      for (const reach of [view.radius + 6, view.radius + 1]) {
        pen.lineTo(view.ringX + view.radius - Math.cos(turn) * reach, view.ringY + Math.sin(turn) * reach);
      }
      pen.strokeStyle = paint(colors.tick, alpha * fade * 0.7);
      pen.stroke();
    }
  }
  const hop = (from, to) => view.hopLimit * Math.min(1, ((to - from) / 165) ** 0.62);
  // Tomorrow would sit on top of today, so it gets a little room.
  const arrive = (day) => (day ? Math.max(dayX(day), view.gutter + 30) : dayX(0));
  // Adds an arc to the current path, up to the part of it already drawn.
  function addHop(from, to, drawn, start = dayX(from), end = dayX(to)) {
    const middle = (start + end) / 2, top = view.ruleY - 2 * hop(from, to);
    const x = mix(mix(start, middle, drawn), mix(middle, end, drawn), drawn);
    const y = mix(mix(view.ruleY, top, drawn), mix(top, view.ruleY, drawn), drawn);
    pen.moveTo(start, view.ruleY);
    pen.quadraticCurveTo(mix(start, middle, drawn), mix(view.ruleY, top, drawn), x, y);
  }
  // Everything else on the calendar: the returns from the five-a-week run in the graph.
  function drawOtherReturns(alpha, time) {
    pen.beginPath();
    for (const row of data.levels.intermediate[5].rows) {
      for (let visit = 2; visit < row.length; visit += 1) {
        const from = Math.abs(row[visit - 1]) - 1, to = Math.abs(row[visit]) - 1;
        const drawn = ease(span(time, from / 260 - 0.2, from / 260 + 0.7));
        if (drawn && to > from) addHop(from, to, drawn);
      }
    }
    pen.lineWidth = 1;
    pen.strokeStyle = paint(colors.tick, alpha * 0.4);
    pen.stroke();
  }
  function drawReturns(alpha, now) {
    const { stops } = OUTCOMES[outcome];
    const time = still.matches ? 9 : (now - outcomeStart) / 1000;
    drawOtherReturns(alpha, still.matches ? 9 : (now - sceneStart) / 1000);
    let from = 0, taken = -99;
    pen.lineCap = "round";
    dot(dayX(0), view.ruleY, 5, colors.ink, alpha);
    stops.forEach(([day, when, what], index) => {
      const drawn = ease(span(time, index * 0.5, index * 0.5 + 0.75));
      const end = arrive(day);
      if (drawn > 0) {
        pen.beginPath();
        addHop(from, day, drawn, arrive(from), end);
        pen.strokeStyle = paint(colors.ink, alpha);
        pen.lineWidth = 2.6;
        pen.stroke();
      }
      const shown = span(time, index * 0.5 + 0.6, index * 0.5 + 0.9);
      dot(end, view.ruleY, 7 * shown, index || outcome === "clean" ? colors.solved : colors.missed, alpha);
      const size = view.narrow ? 14 : 17;
      pen.font = `580 ${size}px ${colors.font}`;
      const wide = Math.max(pen.measureText(when).width, pen.measureText(what).width);
      const left = clamp(end - 6, view.gutter, view.width - view.gutter - wide);
      const top = view.ruleY + 30 + (left < taken + 14 ? 50 : 0);
      taken = left + wide;
      pen.textBaseline = "middle";
      pen.textAlign = "left";
      pen.fillStyle = paint(colors.ink, alpha * shown);
      pen.fillText(when, left, top);
      pen.font = `450 ${size}px ${colors.font}`;
      pen.fillStyle = paint(colors.soft, alpha * shown);
      pen.fillText(what, left, top + size + 5);
      from = day;
    });
  }
  function dot(x, y, radius, color, alpha) {
    if (radius <= 0) return;
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fillStyle = paint(color, alpha);
    pen.fill();
  }
  function drawMark([x, y, angle, length, thick, color, alpha]) {
    if (alpha <= 0.01) return;
    const dx = Math.cos(angle) * length / 2, dy = Math.sin(angle) * length / 2;
    pen.beginPath();
    pen.moveTo(x - dx, y - dy);
    pen.lineTo(x + dx, y + dy);
    pen.lineWidth = thick;
    pen.strokeStyle = paint(color, alpha);
    pen.stroke();
  }
  function drawGraph(alpha, grown, now) {
    pen.font = `450 ${view.label}px ${colors.font}`;
    pen.textBaseline = "alphabetic";
    pen.lineWidth = 1;
    // A full axis, so it stays whole when the marks leave it to become problems.
    pen.beginPath();
    for (let day = 0; day < MARKS; day += 7) {
      pen.moveTo(dayX(day), view.baseY + 4);
      pen.lineTo(dayX(day), view.baseY - 4);
    }
    pen.strokeStyle = paint(colors.tick, alpha);
    pen.stroke();
    for (let month = 1; month <= 6; month += 1) {
      pen.textAlign = month === 6 ? "right" : "center";
      pen.fillStyle = paint(colors.soft, alpha);
      pen.fillText(view.narrow ? String(month) : `Month ${month}`, month === 6 ? view.width - view.gutter : dayX(month * 30.33), view.baseY + (view.narrow ? 24 : 30));
    }
    const settle = still.matches ? 1 : span(now, paceStart + 250, paceStart + 900);
    drawRange(alpha * settle, grown);
    if (pace > 9) drawOneADay(alpha * settle, grown);
    for (let index = MARKS; index < ROWS; index += 1) {
      const row = rows[index];
      if (row && Math.abs(row[1]) <= grown) dot(rowX[index], rowY(index), rowSize() / 2, row[1] > 0 ? colors.solved : colors.missed, alpha * settle);
    }
    rows.forEach((row, index) => {
      if (Math.abs(row[1]) > grown || rowUp[index] < 0.5) return;
      const y = rowY(index);
      const visits = row.slice(2).filter((day) => Math.abs(day) <= grown);
      if (!visits.length) return;
      const strength = alpha * settle * span(rowUp[index], 0.5, 1);
      pen.beginPath();
      pen.moveTo(rowX[index], y);
      pen.lineTo(dayX(Math.abs(visits.at(-1)) - 1), y);
      pen.strokeStyle = paint(colors.tick, strength * 0.28);
      pen.stroke();
      for (const day of visits) dot(dayX(Math.abs(day) - 1), y, view.narrow ? 1.4 : 2.2, day > 0 ? colors.solved : colors.missed, strength * 0.55);
    });
  }

  // From the simulated person who got to the fewest different problems to the one who got to the most.
  function drawRange(alpha, grown) {
    const [low, high] = plan.range;
    const weeks = grown / 7;
    const edge = (counts) => {
      const points = [[dayX(0), view.baseY - 11]];
      for (let week = 1; week <= weeks; week += 1) points.push([dayX(week * 7 - 1), rowY(counts[week - 1] - 1)]);
      return points;
    };
    const top = edge(high), bottom = edge(low);
    pen.beginPath();
    for (const [x, y] of [...top, ...bottom.reverse()]) pen.lineTo(x, y);
    pen.fillStyle = paint(colors.solved, alpha * 0.13);
    pen.fill();
  }
  // The same person at one problem a day, to show what the bigger plan adds.
  function drawOneADay(alpha, grown) {
    const once = data.levels[level][7].rows;
    pen.beginPath();
    once.forEach((row, index) => { if (Math.abs(row[1]) <= grown) pen.lineTo(dayX(Math.abs(row[1]) - 1), rowY(index)); });
    pen.lineWidth = 1.5;
    pen.setLineDash([5, 4]);
    pen.strokeStyle = paint(colors.soft, alpha);
    pen.stroke();
    pen.setLineDash([]);
    const shown = alpha * span(grown, 165, MARKS);
    if (!shown) return;
    pen.font = `450 ${view.label}px ${colors.font}`;
    pen.textAlign = "right";
    pen.textBaseline = "alphabetic";
    const text = "1 a day", x = view.width - view.gutter, y = rowY(once.length - 1) - 9;
    pen.fillStyle = paint(colors.page, shown);
    pen.fillRect(x - pen.measureText(text).width - 5, y - view.label, pen.measureText(text).width + 6, view.label * 1.3);
    pen.fillStyle = paint(colors.soft, shown);
    pen.fillText(text, x, y);
  }
  // Both ends of the range, at the right edge of the graph.
  function drawTotals(alpha, grown) {
    const shown = alpha * span(grown, 165, MARKS);
    if (!shown) return;
    pen.textAlign = "right";
    pen.textBaseline = "middle";
    pen.font = `600 ${view.narrow ? 17 : view.label * 1.5}px ${colors.font}`;
    pen.fillStyle = paint(colors.solved, shown);
    const [low, high] = plan.range.map((counts) => rowY(counts.at(-1) - 1));
    pen.fillText(shownRange[1].toLocaleString("en-US"), view.width - view.gutter, high - (view.narrow ? 14 : 18));
    pen.fillText(shownRange[0].toLocaleString("en-US"), view.width - view.gutter, low + (view.narrow ? 16 : 22));
  }

  function draw(now) {
    pen.clearRect(0, 0, view.width, stage.clientHeight);
    // Typing waits for the title to land. It and the graph play on their own, and scrolling on speeds them up.
    const typed = still.matches ? 1 : Math.min(Math.max(paused[1], span(now, landedAt, landedAt + TYPING)), span(now, landedAt, landedAt + QUICK_TYPING));
    const judged = span(typed, 0.8, 0.97);
    const grown = still.matches ? MARKS : Math.max(paused[3], ease(span(now, graphStart, graphStart + OPENING))) * MARKS;
    updateEditor(typed, judged);

    const places = [dialMark, (index) => frameMark(index, judged), dayMark, (index) => rowMark(index, grown)];
    // Draws something that belongs to a scene where that scene is on the page right now.
    const at = (scene, work) => {
      if (Math.abs(below[scene]) >= stage.clientHeight) return;
      pen.save();
      pen.translate(0, below[scene]);
      work();
      pen.restore();
    };
    const atKoko = dial.at === dial.to && !wrap(dial.at);
    const flying = !still.matches && drawn > 0 && drawn < 1 && atKoko;
    const dialShown = still.matches ? 1 : clamp(1 - drawn * 4);
    if (presence(3)) at(3, () => drawGraph(presence(3), grown, now));
    if (dialShown) at(0, () => { drawMinorTicks(dialShown); drawTitles(dialShown, !flying); });
    movePickedTitle(flying ? drawn / 0.9 : null);
    find("[data-dial-pick]").style.opacity = still.matches ? 1 : clamp(1 - drawn * 7);
    find("[data-mock-title]").style.opacity = flying ? 0 : 1;

    const scene = Math.min(2, Math.floor(drawn));
    const between = drawn - scene;
    if (still.matches) {
      // Nothing travels. Each scene keeps its own marks.
      places.forEach((mark, index) => at(index, () => { pen.lineCap = "round"; for (let each = 0; each < MARKS; each += 1) drawMark(mark(each)); }));
    } else {
      let from = places[scene];
      const to = places[scene + 1];
      if (scene === 0 && between) {
        // Peel the dial off from top to bottom.
        const peeled = Array.from({ length: MARKS }, (_, index) => dialMark(index)).sort((a, b) => a[1] - b[1]);
        from = (index) => peeled[index];
      }
      pen.lineCap = "round";
      for (let index = 0; index < MARKS; index += 1) {
        const moved = ease(clamp(between * 1.45 - scatter[index] * 0.45));
        const a = from(index), b = to(index);
        const lift = Math.sin(Math.PI * moved);
        const turn = Math.atan2(Math.sin(2 * (b[2] - a[2])), Math.cos(2 * (b[2] - a[2]))) / 2;
        drawMark([mix(a[0], b[0], moved), mix(a[1] + below[scene], b[1] + below[scene + 1], moved), a[2] + turn * moved, mix(a[3], b[3], moved) + lift * 12, mix(a[4], b[4], moved),
          blend(blend(a[5], b[5], moved), colors.ink, lift * 0.75), Math.max(mix(a[6], b[6], moved), lift)]);
      }
    }
    if (presence(3)) at(3, () => drawTotals(presence(3), grown));
    if (presence(2)) at(2, () => drawReturns(presence(2), now));
  }

  /* The editor types itself as you scroll */

  let letters = [], shownLetters = -1;
  function splitCode() {
    const code = find("[data-mock-code]");
    const text = code.textContent;
    const pieces = text.split(/(\b(?:def|while|if|else|for|in|return)\b|\b(?:max|sum|ceil|minEatingSpeed)\b)/);
    code.textContent = "";
    letters = [];
    for (const piece of pieces) {
      const kind = /^(?:def|while|if|else|for|in|return)$/.test(piece) ? "is-key" : /^(?:max|sum|ceil|minEatingSpeed)$/.test(piece) ? "is-call" : "";
      for (const letter of piece) {
        const span = document.createElement("span");
        span.textContent = letter;
        if (kind) span.className = kind;
        letters.push(span);
        code.append(span);
      }
    }
  }
  function updateEditor(typed, judged) {
    const count = Math.round(span(typed, 0, 0.7) * letters.length);
    if (count !== shownLetters) {
      letters.forEach((letter, index) => {
        letter.classList.toggle("is-ahead", index >= count);
        letter.classList.toggle("is-caret", index === count - 1 && typed < 0.99);
      });
      const seconds = 60 + Math.round(1062 * count / letters.length);
      find("[data-mock-timer]").textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
      shownLetters = count;
    }
    find("[data-mock-submit]").toggleAttribute("data-pressed", typed > 0.76);
    find("[data-mock-result]").toggleAttribute("data-shown", judged >= 1);
  }

  /* The loop runs only while something moves */

  // Returns the scene that belongs to the scroll position.
  function readScroll() {
    const height = scenes[0].clientHeight, top = story.getBoundingClientRect().top;
    if (still.matches) {
      below = scenes.map((scene) => scene.getBoundingClientRect().top - stage.getBoundingClientRect().top);
      position = below.slice(1).reduce((sum, distance) => sum + clamp(1 - distance / height), 0);
      return Math.round(position);
    }
    reached = clamp(-top / height, 0, LENGTH);
    const scene = STARTS.findLastIndex((start) => reached >= start);
    position = scene + span(reached, STARTS[scene] + STAYS[scene], STARTS[scene] + STAYS[scene] + SWAP);
    paused = STAYS.map((stay, index) => span(reached, STARTS[index], STARTS[index] + stay));
    // Everything moves up a little with every bit of scrolling, so the page never seems to stop. At the end the
    // last scene gathers speed until it moves with the page.
    const leaving = Math.max(0, reached - LENGTH + LEAVE);
    below = MIDDLES.map((middle, index) => -height * (DRIFT * (reached - middle) + TRAVEL * clamp(drawn - index, -1, 1) + (index === 3 ? (1 - DRIFT) * leaving ** 2 / (2 * LEAVE) : 0)));
    return Math.round(position);
  }
  function placeScenes() {
    const active = Math.round(still.matches ? position : drawn);
    scenes.forEach((scene, index) => {
      scene.toggleAttribute("data-active", index === active);
      scene.style.setProperty("--shown", presence(index).toFixed(3));
      scene.style.transform = still.matches ? "" : `translateY(${below[index].toFixed(2)}px)`;
    });
  }
  // A change begins as soon as the reader is clearly on the way to the next scene, and then plays to its end.
  function play(passed) {
    if (heading > 0 ? reached > turned : reached < turned) turned = reached;
    else if (Math.abs(reached - turned) > 0.04) { heading = -heading; turned = reached; }
    const from = Math.floor(position), part = position - from;
    const goal = !part ? position : heading > 0 ? (part > 0.12 ? from + 1 : position) : part < 0.88 ? from : position;
    const step = passed / CHANGE;
    let next = Math.abs(goal - drawn) <= step ? goal : drawn + Math.sign(goal - drawn) * step;
    const behind = (position - next) * Math.sign(goal - drawn);
    // However fast the reader scrolls, this stays close enough that a scene is fully readable during its whole stay.
    if (behind > 0) next = clamp(mix(next, position, 1 - Math.exp(-passed / 90)), position - 0.3, position + 0.18);
    drawn = Math.abs(goal - next) < 0.002 ? goal : next;
    return drawn !== goal;
  }
  // The scroll position at which a scene has arrived.
  const sceneTop = (scene) => (still.matches ? Math.ceil(window.scrollY + spaces[scene].getBoundingClientRect().top) + (scene ? 2 : 0)
    : Math.ceil(window.scrollY + story.getBoundingClientRect().top + STARTS[scene] * scenes[0].clientHeight) + (scene ? 2 : 0));
  function wake(length = 0) {
    awakeUntil = Math.max(awakeUntil, performance.now() + length);
    if (!frame && visible && live) {
      if (performance.now() - lastTime > 250) lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    frame = 0;
    if (!live) return;
    const passed = clamp(now - lastTime, 0, 100);
    lastTime = now;
    readScroll();
    // The story follows Koko, so the dial turns back to it on the way out.
    if (position > 0.02 && drawn < 1 && !drag && wrap(dial.to)) returnToKoko();
    const before = drawn;
    const changing = still.matches ? false : play(passed);
    if (still.matches) drawn = Math.round(position);
    else readScroll(); // Places the scenes for what is shown now.
    if (position > 0 && position < 1 && heading > 0 && drawn < 0.1) landedAt = Number.MAX_SAFE_INTEGER; // Not yet.
    if (before < 0.95 && drawn >= 0.95) landedAt = now;
    if (before < 2.5 && drawn >= 2.5) graphStart = now;
    if (before < 1.5 && drawn >= 1.5) { sceneStart = now + 150; outcomeStart = now + 400; }

    if (dial.to !== dial.at && !drag) {
      const done = dial.length ? span(now, dial.start, dial.start + dial.length) : 1;
      dial.at = mix(dial.from, dial.to, 1 - (1 - done) ** 4);
      if (done >= 1) dial.at = dial.to;
    }
    if (autoLeft > 0 && !still.matches && position < 0.02 && now > nextAuto && !drag) {
      autoLeft -= 1;
      nextAuto = now + 4200;
      nextPick();
    }

    let moving = false;
    const settling = still.matches ? 1 : 1 - Math.exp(-passed / 140);
    for (let index = 0; index < ROWS; index += 1) {
      const row = rows[index];
      const goalX = row ? dayX(Math.abs(row[1]) - 1) : rowX[index];
      const goalUp = row ? 1 : 0;
      rowX[index] = mix(rowX[index], goalX, settling);
      rowUp[index] = mix(rowUp[index], goalUp, settling);
      if (Math.abs(goalX - rowX[index]) > 0.3 || Math.abs(goalUp - rowUp[index]) > 0.004) moving = true;
    }
    tall = mix(tall, tallest(), settling);
    if (Math.abs(tall - tallest()) > 0.1) moving = true;
    if (shownRange.some((shown, end) => shown !== range[end])) {
      showRange(shownRange.map((shown, end) => {
        const gap = range[end] - shown;
        return still.matches ? range[end] : shown + Math.sign(gap) * Math.ceil(Math.abs(gap) * 0.12);
      }));
      moving = true;
    }

    draw(now);
    placeScenes();
    if (position < 2.7) find("[data-chart-tip]").hidden = true;

    const waiting = autoLeft > 0 && !still.matches && position < 0.02;
    if (moving || changing || now < awakeUntil || dial.to !== dial.at || (drawn > 1.4 && drawn < 2.6 && now < outcomeStart + 3000) || now < paceStart + 1000 || (now >= landedAt && now < landedAt + TYPING + 50) || now < graphStart + OPENING + 50) wake();
    else if (waiting) window.setTimeout(wake, Math.max(0, nextAuto - now) + 20);
  }

  /* Controls */

  function bindControls() {
    const { signal } = new AbortController();
    const stopAuto = () => { autoLeft = 0; };
    find("[data-dial-spin]").addEventListener("click", () => { stopAuto(); nextPick(1300); }, { signal });
    story.addEventListener("pointerdown", (event) => {
      if (position > 0.1 || !live || event.button || event.target.closest("a, button, .scene-copy") || event.clientX < view.ringX - 40) return;
      drag = { y: event.clientY, at: dial.at, touch: event.pointerType === "touch", moved: false };
      if (!drag.touch) { event.preventDefault(); story.setPointerCapture(event.pointerId); }
    });
    story.addEventListener("pointermove", (event) => {
      if (drag && !drag.touch) {
        const distance = event.clientY - drag.y;
        if (Math.abs(distance) > 4) { drag.moved = true; stopAuto(); find("[data-dial-pick]").setAttribute("data-spinning", ""); }
        dial.at = dial.to = drag.at - distance / 44;
        wake(60);
      } else if (live && position > 2.9) showTip(event);
      story.style.cursor = drag?.moved ? "grabbing" : live && position < 0.1 && event.clientX > view.ringX - 40 && !event.target.closest("a, button") ? "grab" : "";
    });
    const drop = (event) => {
      if (!drag) return;
      const { moved, touch, y } = drag;
      drag = null;
      if (event.type === "pointercancel" && touch) return;
      stopAuto();
      const top = scenes[0].getBoundingClientRect().top;
      spinTo(moved ? Math.round(dial.at) : slotAt(y - top), moved ? 320 : 800);
    };
    story.addEventListener("pointerup", drop);
    story.addEventListener("pointercancel", drop);
    story.addEventListener("pointerleave", () => { find("[data-chart-tip]").hidden = true; });

    find("[data-outcomes]").addEventListener("change", (event) => {
      outcome = event.target.value;
      outcomeStart = performance.now();
      find("[data-outcome-result]").textContent = OUTCOMES[outcome].text;
      wake(2600);
    });

    const count = find("#welcomePace"), unit = find("#welcomePaceUnit"), skill = find("#welcomeLevel");
    const setPlan = () => {
      const next = Number(unit.value) * Number(count.value);
      if (pace !== next || level !== skill.value) paceStart = performance.now();
      pace = next;
      level = skill.value;
      plan = data.levels[level][pace];
      rows = plan.rows;
      const [low, high] = plan.range.map((counts) => counts.at(-1));
      const step = high > 300 ? 10 : 5;
      range = [Math.floor(low / step) * step, Math.ceil(high / step) * step];
      const attempts = pace * data.days / 7;
      find("[data-pace-attempts]").textContent = attempts.toLocaleString("en-US");
      find("[data-pace-repeats]").textContent = (attempts - rows.length).toLocaleString("en-US");
      find("[data-pace-key]").textContent = rows[0][0] < 0 ? "Each dot is a problem’s first attempt," : "Each row is one problem and each dot an attempt,";
      find("[data-pace-level]").textContent = `${LEVELS[level][0]} here means solving ${LEVELS[level][1]} of new Mediums unaided`;
      if (!visible || !live) showRange(range);
      if (live) measure(); // Longer text leaves less room for the graph.
      wake(1000);
    };
    // Changing the unit keeps the plan as close as it can: seven a week becomes one a day.
    const setUnit = (wanted) => {
      const choices = unit.value === "7" ? data.dayPaces : data.weekPaces;
      const nearest = choices.reduce((best, item) => (Math.abs(item - wanted) < Math.abs(best - wanted) ? item : best));
      count.replaceChildren(...choices.map((item) => new Option(item, item, item === nearest, item === nearest)));
      setPlan();
    };
    skill.replaceChildren(...Object.entries(LEVELS).map(([value, [name]]) => new Option(name, value, value === level, value === level)));
    count.addEventListener("change", setPlan);
    skill.addEventListener("change", setPlan);
    unit.addEventListener("change", () => setUnit(pace / Number(unit.value)));
    count.disabled = unit.disabled = skill.disabled = false;
    unit.value = "7";
    setUnit(3);
    showRange(range);

    // Keyboard and screen-reader users can move into a scene that isn't on screen yet.
    story.addEventListener("focusin", (event) => {
      const scene = scenes.findIndex((item) => item.contains(event.target));
      if (scene < 0 || !live || readScroll() === scene || !event.target.matches(":focus-visible")) return;
      window.scrollTo({ top: sceneTop(scene), behavior: "instant" });
    });
  }
  function showTip(event) {
    const tip = find("[data-chart-tip]");
    const bounds = scenes[3].getBoundingClientRect();
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    const index = Math.round((view.baseY - 11 - y) / ((view.baseY - 11 - view.chartTop) / tall)) - 1;
    const row = rows[index];
    const inside = row && row[0] >= 0 && x > rowX[index] - 14 && x < dayX(Math.abs(row.at(-1)) - 1) + 14;
    tip.hidden = !inside;
    if (!inside) return;
    const visits = row.slice(1);
    const again = visits.length - 1;
    tip.textContent = `${data.titles[row[0]][0]}: ${visits[0] > 0 ? "solved" : "missed"} on day ${Math.abs(visits[0])}${again ? `, back ${again === 1 ? "once" : again === 2 ? "twice" : `${again} times`}` : ""}`;
    tip.style.transform = `translate(${clamp(x + 14, 8, view.width - tip.offsetWidth - 8)}px, ${y - tip.offsetHeight - 12}px)`;
  }

  /* The rest of the page */

  // LeetCode titles get ticked off as the section scrolls past. A few stay open.
  function buildHistory() {
    const holder = find("[data-history]");
    const list = find("[data-history-titles]");
    const items = HISTORY.slice(0, innerWidth <= 860 ? 24 : 44).map((title) => {
      const item = document.createElement("span");
      item.textContent = title;
      list.append(item, " ");
      return item;
    });
    const solvable = items.filter((_, index) => index % 7 !== 3 && index % 11 !== 6);
    let shown = -1;
    const mark = () => {
      const bounds = holder.getBoundingClientRect();
      const along = still.matches ? 1 : span(innerHeight - bounds.top, innerHeight * 0.3, (innerHeight + bounds.height) * 0.48);
      const count = Math.round(along * solvable.length);
      if (count === shown) return;
      shown = count;
      solvable.forEach((item, index) => item.toggleAttribute("data-solved", index < count));
      find("[data-history-count]").textContent = count;
    };
    window.addEventListener("scroll", mark, { passive: true });
    mark();
  }

  /* The dial again, behind the closing line. It turns as the page scrolls. */

  const closing = find("[data-close]");
  const closeCanvas = find("[data-close-canvas]");
  let closeView, closeColors, closeFrame = 0;
  function measureClose() {
    const width = closing.clientWidth, height = closing.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    closeCanvas.width = Math.round(width * ratio);
    closeCanvas.height = Math.round(height * ratio);
    closeCanvas.getContext("2d").setTransform(ratio, 0, 0, ratio, 0, 0);
    const narrow = width <= 860;
    closeView = { width, height, narrow, gap: 26, radius: Math.max(width * (narrow ? 1.9 : 0.7), 720), ringX: narrow ? width * 0.1 : width * 0.56, ringY: height * (narrow ? 0.7 : 0.5), titleSize: narrow ? 24 : clamp(width * 0.0285, 28, 46), reach: height * (narrow ? 0.34 : 0.54) };
    turnClose();
  }
  function turnClose() {
    landing.toggleAttribute("data-over-dark", closing.getBoundingClientRect().top < 40);
    if (closeFrame) return;
    closeFrame = requestAnimationFrame(() => {
      closeFrame = 0;
      const bounds = closing.getBoundingClientRect();
      if (bounds.top > innerHeight || bounds.bottom < 0) return;
      const along = still.matches ? 1 : clamp((innerHeight - bounds.top) / bounds.height);
      const kept = [pen, view, colors, dial];
      pen = closeCanvas.getContext("2d");
      view = closeView;
      colors = closeColors;
      // Stops on House Robber, a new problem. On the way it lingers on each title rather than between two.
      const turned = 11 - (1 - along) ** 2 * 14, nearest = Math.round(turned);
      dial = { at: nearest + 16 * (turned - nearest) ** 5 };
      pen.clearRect(0, 0, view.width, view.height);
      drawMinorTicks(1);
      drawTitles(1, true);
      pen.lineCap = "round";
      for (let index = 0; index < MARKS; index += 1) drawMark(dialMark(index));
      [pen, view, colors, dial] = kept;
    });
  }

  // The text takes other room until its font is here, so the page can have been shorter, or stacked, when the
  // position was restored. Unless the reader has scrolled since, this goes to the exact place again.
  let restored = null;
  function restoreAgain() {
    if (!restored || Math.abs(window.scrollY - restored.reached) > 2) return false;
    window.scrollTo({ top: restored.saved, behavior: "instant" });
    restored.reached = window.scrollY;
    if (live) jumpHere();
    return true;
  }
  function keepScroll() {
    const key = "solve.landing.scroll";
    try {
      const saved = Number(sessionStorage.getItem(key));
      const visit = performance.getEntriesByType("navigation")[0]?.type;
      if (saved && ["reload", "back_forward"].includes(visit)) {
        window.scrollTo({ top: saved, behavior: "instant" });
        restored = { saved, reached: window.scrollY };
      }
      sessionStorage.removeItem(key);
      // The browser restores late, when everything has loaded. By then someone may have scrolled on.
      history.scrollRestoration = "manual";
      window.addEventListener("pagehide", () => {
        history.scrollRestoration = "auto";
        try { if (!landing.hidden) sessionStorage.setItem(key, String(Math.round(window.scrollY))); } catch { /* Storage is full or blocked. */ }
      });
    } catch { /* Without storage the browser's own restoring has to do. */ }
  }

  // Fits the page to the window or the text again, with the reader at the same place.
  function refitAll() {
    notePlace();
    const kept = place;
    if (rows) layout();
    else shape();
    if (!restoreAgain()) returnToPlace(kept);
  }
  async function start() {
    colors = readColors(landing);
    closeColors = readColors(closing);
    buildSlots();
    splitCode();
    // Big plans store only the day of the first visit.
    for (const plans of Object.values(data.levels)) {
      for (const item of Object.values(plans)) item.rows = item.rows.map((row) => (typeof row === "number" ? [-1, row] : row));
    }
    plan = data.levels[level][pace];
    rows = plan.rows;
    bindControls();
    story.removeAttribute("data-loading");
    await fontReady;
    refitAll();
    nextAuto = performance.now() + 2600;
    // The stage ignores a phone's toolbar sliding away, so that doesn't disturb a scene.
    const sizeNow = () => `${landing.clientWidth}x${live ? scenes[0].clientHeight : window.innerHeight}`;
    let size = "";
    const refit = () => {
      const next = sizeNow();
      if (next === size) return;
      const kept = place;
      layout();
      returnToPlace(kept);
      size = sizeNow();
    };
    size = sizeNow();
    notePlace();
    window.addEventListener("resize", refit);
    // The sign-in notes appear after the page has loaded.
    new MutationObserver(() => { const kept = place; layout(); returnToPlace(kept); }).observe(scenes[0].querySelector(".scene-copy"), { subtree: true, attributes: true, attributeFilter: ["hidden"] });
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(story);
    window.addEventListener("scroll", () => { notePlace(); wake(200); turnClose(); }, { passive: true });
    still.addEventListener("change", layout);
    new MutationObserver(() => { colors = readColors(landing); closeColors = readColors(closing); wake(); turnClose(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const study = find("[data-study]");
    if (!still.matches) {
      study.setAttribute("data-waiting", "");
      new IntersectionObserver(([entry], observer) => {
        if (!entry.isIntersecting) return;
        study.removeAttribute("data-waiting");
        observer.disconnect();
      }, { threshold: 0.45 }).observe(study);
    }
  }

  find(".welcome-brand").addEventListener("click", () => window.scrollTo(0, 0));

  // Signed-in visitors never see the landing page, so its data loads only when it is shown.
  let started = false, failed = false, fontReady;
  async function check() {
    if (started || landing.hidden) return;
    started = true;
    // Safari can run this before the styles are here, and without them every measurement is wrong.
    const pending = [...document.querySelectorAll("link[rel=stylesheet]")].filter((link) => !link.sheet);
    await Promise.all(pending.map((link) => new Promise((done) => { link.onload = link.onerror = done; window.setTimeout(done, 5000); })));
    const script = document.createElement("script");
    script.src = landing.dataset.landingData;
    // The page takes its shape before anyone can scroll. The drawing follows once its data is here.
    story.style.setProperty("--length", LENGTH + 1);
    story.style.setProperty("--tuck", TUCK);
    spaces.forEach((space, scene) => space.style.setProperty("--from", STARTS[scene]));
    shape();
    // Until the drawing is here, the scenes follow the scroll by themselves.
    window.addEventListener("scroll", () => { if (live && !rows) jumpHere(); }, { passive: true });
    buildHistory();
    keepScroll();
    const settle = () => {
      if (failed) return;
      refitAll();
      restored = null;
    };
    // The drawing waits a moment for the font. A slower font still gets everything measured again.
    const arrived = document.fonts.load('560 40px "Instrument Sans"').catch(() => {}).then(settle);
    fontReady = Promise.race([arrived, new Promise((done) => { window.setTimeout(done, 1500); })]);
    const stack = () => { failed = true; notePlace(); live = false; story.classList.remove("is-live", "is-pinned"); for (const scene of scenes) { scene.style.transform = ""; scene.style.removeProperty("--shown"); } returnToPlace(place); };
    story.setAttribute("data-loading", "");
    script.onload = () => { data = window.SOLVE_LANDING_DATA; if (data && pen) start(); else stack(); };
    script.onerror = stack;
    document.head.append(script);
  }
  new MutationObserver(check).observe(landing, { attributes: true, attributeFilter: ["hidden"] });
  check();
})();
