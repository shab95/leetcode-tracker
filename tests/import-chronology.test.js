const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const history = require('../extension/leetcode-history/session-history');
const hostedHistory = require('../hosted-import-history');
const engine = require('../recommendation-engine');

const problem = { slug: 'two-sum', title: 'Two Sum' };
const a = { id: '1', at: '2026-12-20T23:00:00Z', date: '2026-12-21', result: 'Accepted' };
const b = { id: '2', at: '2026-12-21T01:00:00Z', date: '2026-12-20', result: 'Wrong Answer' };
const scan = (rows, capturedAt, coverage = 'complete', count = rows.length) => history.fromDetails(
  { ...problem, reportedSubmissions: count }, rows, { complete: coverage === 'complete', capturedAt });
const first = () => scan([a], '2026-12-21T00:00:00Z');
const incoming = () => scan([{ ...a, date: '2026-12-20' }, b], '2026-12-21T02:00:00Z');
const input = (entries, problems = [], now = '2026-12-22T00:00:00Z') => ({
  today: '2026-12-22', now, state: { problems, leetcodeImportHistory: entries },
});

test('cross-zone rescans preserve recorded days and use the last exact event', () => {
  const merged = hostedHistory.mergeEntries([first()], [incoming()]);
  const entry = merged[0];
  assert.deepEqual(entry.submissions.map(({id, date}) => [id, date]), [['1', '2026-12-21'], ['2', '2026-12-20']]);
  assert.equal(entry.lastSubmitted, '2026-12-20');
  assert.equal(entry.lastAccepted, false);
  assert.deepEqual(hostedHistory.mergeEntries(merged, [incoming()]), merged);
  const exposure = engine.v4ImportExposure(input(merged));
  assert.deepEqual(exposure.profiles['two-sum'], { status: 'external', lastDate: '2026-12-20', accepted: false });
  assert.equal(exposure.acceptedDates['two-sum'], '2026-12-21');
  assert.deepEqual(engine.v4DueDates(input(merged)), engine.v4DueDates(input([])));
});

test('legacy 0.4.9-shaped complete payloads are repaired by hosted normalization', () => {
  const merged = hostedHistory.mergeEntries([first()], [incoming()])[0];
  const legacy = { ...merged, lastSubmitted: '2026-12-21', lastAccepted: false };
  assert.deepEqual(hostedHistory.mergeEntries([], [legacy])[0], merged);
  assert.equal(engine.v4ImportExposure(input([legacy])).profiles['two-sum'].lastDate, '2026-12-20');
});

test('partial, unknown, future and tied histories keep conservative behavior', () => {
  const partial = scan([a, { ...b, accepted: null, result: undefined }], '2026-12-21T02:00:00Z', 'partial', 3);
  assert.notEqual(partial.coverage, 'complete');
  const partialProfile = engine.v4ImportExposure(input([partial])).profiles['two-sum'];
  assert.equal(partialProfile.lastDate, '2026-12-21');
  const unknown = hostedHistory.mergeEntries([], [scan([a, { ...b, result: undefined, accepted: null }], '2026-12-21T02:00:00Z')])[0];
  const unknownProfile = engine.v4ImportExposure(input([unknown])).profiles['two-sum'];
  assert.equal(unknownProfile.accepted, null);
  assert.equal(unknownProfile.lastDate, '2026-12-20');
  const future = scan([a, { ...b, at: '2026-12-22T02:00:00Z', date: '2026-12-22' }], '2026-12-22T03:00:00Z');
  const futureProfile = engine.v4ImportExposure(input([future])).profiles['two-sum'];
  assert.equal(futureProfile.lastDate, '2026-12-21');
  assert.equal(futureProfile.accepted, true);
  const tied = scan([a, { ...b, at: a.at }], '2026-12-21T02:00:00Z');
  assert.equal(tied.lastSubmitted, '2026-12-21');
});

test('reflection counts attempts in exact order across stored local days', () => {
  const source = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  const start = source.indexOf('function describeImportedTries(');
  const end = source.indexOf('\nfunction importTriesLabel(', start);
  assert.ok(start >= 0 && end > start);
  const describe = vm.runInNewContext(`(${source.slice(start, end)})`, { toIsoDate: (d) => d.toISOString().slice(0, 10) });
  const entry = hostedHistory.mergeEntries([first()], [incoming()])[0];
  assert.equal(describe(entry, '', '2026-12-20', new Date('2026-12-22T00:00:00Z')), '1 failed try since your last acceptance');
});

test('reflection does not infer order when legacy sessions accompany timed rows', () => {
  const source = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  const start = source.indexOf('function describeImportedTries(');
  const end = source.indexOf('\nfunction importTriesLabel(', start);
  assert.ok(start >= 0 && end > start);
  const describe = vm.runInNewContext(`(${source.slice(start, end)})`, { toIsoDate: (d) => d.toISOString().slice(0, 10) });
  const record = {
    ...problem, reportedSubmissions: 2, coverage: 'complete', capturedAt: '2026-12-22T00:00:00Z',
    submissions: [
      { id: '1', date: '2026-12-20', at: '2026-12-20T10:00:00Z', result: 'Wrong Answer' },
      { id: '2', date: '2026-12-20', at: '2026-12-20T11:00:00Z', result: 'Accepted' },
    ],
    sessions: [{ startedAt: '2026-12-20T10:15:00Z', endedAt: '2026-12-20T10:45:00Z', submissions: 1, outcome: 'unknown' }],
  };
  const [entry] = hostedHistory.mergeEntries([], [record]);
  assert.equal(entry.coverage, 'complete');
  assert.equal(describe(entry, '', '2026-12-20', new Date('2026-12-22T00:00:00Z')),
    '1 accepted · 1 failed try captured · order unavailable');
});

test('adapter leaves captured input untouched and does not turn covered activity into a log prompt', () => {
  const prior = first();
  const next = incoming();
  const original = structuredClone([prior, next]);
  const merged = hostedHistory.mergeEntries([prior], [next]);
  assert.deepEqual([prior, next], original);
  const graded = [{ ...problem, id: 'two-sum', titleSlug: 'two-sum', reviewHistory: [
    { id: 'grade-1', date: '2026-12-21', occurredAt: '2026-12-21T03:00:00Z', grade: 'green' },
  ] }];
  const source = structuredClone(graded);
  const exposure = engine.v4ImportExposure(input(merged, graded));
  assert.equal(exposure.profiles['two-sum'].status, 'covered');
  assert.deepEqual(graded, source);
  assert.deepEqual(engine.v4DueDates(input(merged, graded)), engine.v4DueDates(input([], graded)));
});

test('hosted API persists and returns repaired legacy history across repeated saves', async (t) => {
  const { startIsolatedHosted } = require('./helpers/hosted-server');
  const hosted = await startIsolatedHosted();
  t.after(() => hosted.close());
  const account = await hosted.createSession({ id: 1 });
  const baseHeaders = { 'X-Forwarded-Proto': 'https', Cookie: account.cookie };
  const me = await (await fetch(`${hosted.origin}/api/me`, { headers: baseHeaders })).json();
  const headers = { ...baseHeaders, 'X-Tracker-Session': me.sessionBinding };
  const read = async () => (await fetch(`${hosted.origin}/api/state`, { headers })).json();
  const initial = await read();
  const raw = history.mergeEntries([first()], [incoming()]);
  assert.equal(raw[0].lastSubmitted, '2026-12-21');
  let state = initial;
  for (let i = 0; i < 2; i++) {
    const res = await fetch(`${hosted.origin}/api/state`, { method: 'POST', headers: {
      ...headers, Origin: hosted.appOrigin, 'Content-Type': 'application/json',
    }, body: JSON.stringify({ ...state, leetcodeImportHistory: raw }) });
    assert.equal(res.status, 200);
    state = await read();
    assert.equal(state.leetcodeImportHistory[0].lastSubmitted, '2026-12-20');
    assert.equal(state.leetcodeImportHistory[0].lastAccepted, false);
    assert.deepEqual(state.leetcodeImportHistory[0].submissions.map(({ id, date }) => [id, date]),
      [['1', '2026-12-21'], ['2', '2026-12-20']]);
    assert.deepEqual(state.problems, initial.problems);
    assert.deepEqual(state.sessions, initial.sessions);
  }
});
