const assert = require("node:assert/strict");
const test = require("node:test");
const stateV5 = require("../state-v5.js");

test("a yellow solved alone holds its stage and streak; an older or helped one steps back", () => {
  const solo = { grade: "yellow", assistance: "none", gradingVersion: 2 };
  assert.equal(stateV5.isIndependentAttempt(solo), true);
  assert.equal(stateV5.isIndependentAttempt({ ...solo, assistance: "hint" }), false);
  assert.equal(stateV5.isIndependentAttempt({ ...solo, gradingVersion: undefined }), false);
  assert.equal(stateV5.nextStageForGrade("yellow", 3, 0, { solvedAlone: true }), 3);
  assert.equal(stateV5.nextStageForGrade("yellow", 3), 2);
});

test("a slow brute-force solve never keeps a higher stage than a quick one", () => {
  const options = { solutionQuality: "brute-force", solvedAlone: true };
  assert.equal(stateV5.nextStageForGrade("yellow", 4, 0, options), stateV5.nextStageForGrade("green", 4, 0, options));
  assert.equal(stateV5.nextStageForGrade("yellow", 4, 0, { solvedAlone: true }), 4);
});
