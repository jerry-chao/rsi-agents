import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blindEval, initialState, refine, rollback, screen, validateJobs, validateProfile, versionOf } from './agent.mjs';
import { jobs, profile, rounds, test as holdout } from './fixtures.mjs';

function evolve(state, i) {
  const { feedback, selection } = rounds[i];
  return refine(profile, state, feedback, selection);
}

test('two accepted rounds improve independently held-out decisions; third round is rejected', () => {
  const state = initialState();
  const outcomes = rounds.map((_, i) => evolve(state, i));
  assert.deepEqual(outcomes.map(({ status }) => status), ['accepted', 'accepted', 'rejected']);
  assert.deepEqual(outcomes.map(({ proposal }) => proposal.rule), ['presales', 'heavy_oncall', 'onsite']);
  assert.deepEqual(outcomes[2].regressions, ['s32']);
  assert.deepEqual(versionOf(state, 'H1').rules, ['presales']);
  assert.deepEqual(versionOf(state).rules, ['presales', 'heavy_oncall']);
  const report = blindEval(profile, state, holdout, ['H0', 'H1', 'H2']);
  assert.deepEqual(report.results.map(({ correct }) => correct), [5, 7, 8]);
  assert.deepEqual(report.pairs.map(({ wins, losses }) => [wins, losses]), [[2, 0], [1, 0]]);
});

test('rollback only changes the active version, preserves artifacts and restores prior behavior', () => {
  const state = initialState();
  evolve(state, 0);
  evolve(state, 1);
  const before = screen(profile, jobs[1], versionOf(state));
  assert.equal(before.decision, 'review');
  assert.match(before.evidence[0].line, /每周夜间值班/);
  assert.equal(rollback(state, 'H1'), 'H1');
  assert.equal(screen(profile, jobs[1], versionOf(state)).decision, 'shortlist');
  assert.equal(versionOf(state, 'H2').parent, 'H1');
  assert.deepEqual(state.history.at(-1), { type: 'rollback', from: 'H2', to: 'H1' });
  assert.throws(() => rollback(state, 'H8'), /未知版本/);
});

test('location gate remains fixed, including unknown city', () => {
  const state = initialState();
  evolve(state, 0);
  evolve(state, 1);
  const version = versionOf(state);
  assert.equal(screen(profile, { ...jobs[1], city: '深圳' }, version).decision, 'skip');
  assert.equal(screen(profile, { ...jobs[1], city: '  ' }, version).decision, 'review');
  assert.match(screen(profile, jobs[2], version).reason, /工作地点未知/);
});

test('reused task IDs and malformed inputs fail before the policy changes', () => {
  const state = initialState();
  const { feedback } = rounds[0];
  assert.throws(() => refine(profile, state, feedback, feedback), /已用于/);
  assert.deepEqual(state, initialState());
  evolve(state, 0);
  assert.throws(() => evolve(state, 0), /已用于/);
  assert.throws(() => blindEval(profile, state, feedback, ['H1']), /已用于/);
  assert.throws(() => validateJobs([jobs[0], jobs[0]]), /重复/);
  assert.throws(() => validateProfile({ allowedCities: [] }), /allowedCities/);
  assert.throws(() => validateJobs([{ job: jobs[0], expected: 'apply' }], true), /非法/);
});

test('one feedback example cannot promote a preference even if the selection likes it', () => {
  const state = initialState();
  const { feedback, selection } = rounds[0];
  assert.equal(refine(profile, state, feedback.slice(0, 1), selection).status, 'no_candidate');
  assert.equal(state.active, 'H0');
});
