const assert = require("node:assert/strict");
const test = require("node:test");
const { startIsolatedHosted } = require("./helpers/hosted-server");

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
    const updates = env.releaseNotes.updates;
    const titles = updates.map((update) => update.title);
    assert.equal(titles.includes("Import from desktop Chrome"), flags.leetcodeImport);
    assert.equal(titles.includes("Understand a new scan"), flags.leetcodeImport);
    assert.equal(titles.includes("More room for new problems"), flags.leetcodeImport && flags.practiceV2 && flags.recommendationV4);
    assert.equal(/bring your existing LeetCode history/.test(updates[0].description), flags.leetcodeImport);
    assert.ok(!JSON.stringify([env.releaseNotes, ...env.pastReleaseNotes]).includes("hostedFeatures"));
    assert.ok(!JSON.stringify([env.releaseNotes, ...env.pastReleaseNotes]).includes("hostedFallbackDescription"));
    const old = env.pastReleaseNotes.find((release) => release.id === "2026-12-practice-and-import");
    assert.match(old.updates.find((update) => update.title === "Safer restores").description, /keeps distinct problems/);
  });
}
