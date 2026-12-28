const assert = require("node:assert/strict");
const test = require("node:test");
const { startIsolatedHosted } = require("./helpers/hosted-server");
const { startIsolatedQa } = require("./helpers/qa-server");

for (const flags of [
  { leetcodeImport: false, practiceV2: true, recommendationV4: true },
  { leetcodeImport: true, practiceV2: false, recommendationV4: true },
  { leetcodeImport: true, practiceV2: true, recommendationV4: false },
  { leetcodeImport: true, practiceV2: true, recommendationV4: true },
]) {
  test(`hosted release notes follow feature flags ${JSON.stringify(flags)}`, async (t) => {
    const hosted = await startIsolatedHosted(flags);
    t.after(() => hosted.close());
    const env = await (await fetch(`${hosted.origin}/api/env`)).json();
    const releases = [env.releaseNotes, ...env.pastReleaseNotes];
    assert.deepEqual(releases.slice(1, 4).map((release) => release.id).filter((id) => id.startsWith("2026-12-28")), [
      ...(flags.recommendationV4 ? ["2026-12-28-easier-picks"] : []), "2026-12-28-practice-progress", "2026-12-28-velocity",
    ]);
    assert.equal(env.releaseNotes.id, "2026-12-28-clearer-practice");
    const latestTitles = env.releaseNotes.updates.map((update) => update.title);
    assert.ok(latestTitles.includes("Save without losing your place"));
    assert.ok(latestTitles.includes("Get to your notes sooner"));
    assert.equal(latestTitles.includes("See what changed after a scan"), flags.leetcodeImport);
    assert.ok(latestTitles.includes("Try a sample recommendation"));
    const progress = releases.find((release) => release.id === "2026-12-28-practice-progress");
    assert.match(progress.updates.find((update) => update.title === "Explore eight weeks of example practice").description, /Move through the weeks/);
    const memory = releases.find((release) => release.id === "2026-12-27-memory-example");
    assert.match(memory.updates.find((update) => update.title === "Try the six-week memory example").description, /choose a day or press Play/);
    const welcome = env.pastReleaseNotes.find((release) => release.id === "2026-12-27-solve");
    const updates = env.pastReleaseNotes.find((release) => release.id === "2026-12-26-first-practice").updates;
    const titles = updates.map((update) => update.title);
    assert.equal(titles.includes("Import from desktop Chrome"), flags.leetcodeImport);
    assert.equal(titles.includes("Understand a new scan"), flags.leetcodeImport);
    assert.equal(titles.includes("More room for new problems"), flags.leetcodeImport && flags.practiceV2 && flags.recommendationV4);
    assert.equal(/bring your existing LeetCode history/.test(updates[0].description), flags.leetcodeImport);
    assert.equal(welcome.updates.some((update) => update.title === "Bring your LeetCode history"), flags.leetcodeImport);
    assert.match(welcome.updates.find((update) => update.title === "Your account and privacy").description, /delete your account/);
    assert.match(welcome.updates.find((update) => update.title === "Keep a copy of your practice").description, /Recovery copies may remain temporarily/);
    assert.ok(!JSON.stringify([env.releaseNotes, ...env.pastReleaseNotes]).includes("hostedFeatures"));
    assert.ok(!JSON.stringify([env.releaseNotes, ...env.pastReleaseNotes]).includes("hostedFallbackDescription"));
    assert.ok(!JSON.stringify([env.releaseNotes, ...env.pastReleaseNotes]).includes("hostedOnly"));
    const old = env.pastReleaseNotes.find((release) => release.id === "2026-12-practice-and-import");
    assert.match(old.updates.find((update) => update.title === "Safer restores").description, /keeps distinct problems/);
  });
}

test("legacy local release notes skip the hosted welcome example", async (t) => {
  const local = await startIsolatedQa();
  t.after(() => local.close());
  const env = await (await fetch(`${local.origin}/api/env`)).json();
  assert.equal(env.releaseNotes.id, "2026-12-28-clearer-practice");
  assert.ok(!env.releaseNotes.updates.some((update) => update.title === "Try a sample recommendation"));
  assert.ok(!env.releaseNotes.updates.some((update) => update.title === "See what changed after a scan"));
  assert.ok(!env.pastReleaseNotes.some((release) => release.id === "2026-12-27-memory-example"));
  assert.ok(!env.pastReleaseNotes.some((release) => release.id === "2026-12-28-practice-progress"));
});
