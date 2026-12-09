import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  blindEval, duplicateIds, initialState, refine, rollback, screen, validateProfile, validateSheets, versionOf,
} from './agent.mjs';
import { profile, rounds, sheets, test as holdout } from './fixtures.mjs';

function evolve(state, i) {
  const { feedback, selection } = rounds[i];
  return refine(profile, state, feedback, selection);
}

test('two accepted rounds improve independently held-out decisions; third round is rejected', () => {
  const state = initialState();
  const outcomes = rounds.map((_, i) => evolve(state, i));
  assert.deepEqual(outcomes.map(({ status }) => status), ['accepted', 'accepted', 'rejected']);
  assert.deepEqual(outcomes.map(({ proposal }) => proposal.rule), ['payee_not_master', 'subject_unknown', 'company_conflict']);
  assert.deepEqual(outcomes[2].regressions, ['s32']);
  assert.deepEqual(versionOf(state, 'H1').rules, ['payee_not_master']);
  assert.deepEqual(versionOf(state).rules, ['payee_not_master', 'subject_unknown']);
  const report = blindEval(profile, state, holdout, ['H0', 'H1', 'H2']);
  assert.deepEqual(report.results.map(({ correct }) => correct), [5, 7, 8]);
  assert.deepEqual(report.pairs.map(({ wins, losses }) => [wins, losses]), [[2, 0], [1, 0]]);
});

test('rollback only changes the active version, preserves artifacts and restores prior behavior', () => {
  const state = initialState();
  evolve(state, 0);
  evolve(state, 1);
  const before = screen(profile, sheets[1], versionOf(state));
  assert.equal(before.decision, 'review');
  assert.equal(before.evidence[0].rule, 'subject_unknown');
  assert.equal(rollback(state, 'H1'), 'H1');
  assert.equal(screen(profile, sheets[1], versionOf(state)).decision, 'accept');
  assert.equal(versionOf(state, 'H2').parent, 'H1');
  assert.deepEqual(state.history.at(-1), { type: 'rollback', from: 'H2', to: 'H1' });
  assert.throws(() => rollback(state, 'H8'), /未知版本/);
});

test('company gate remains fixed, including unknown company', () => {
  const state = initialState();
  evolve(state, 0);
  evolve(state, 1);
  const version = versionOf(state);
  assert.equal(screen(profile, { ...sheets[1], company: 'jinhua' }, version).decision, 'reject');
  assert.equal(screen(profile, { ...sheets[1], company: '  ' }, version).decision, 'review');
  assert.match(screen(profile, { ...sheets[1], company: null }, version).reason, /付款主体未知/);
});

test('a sheet without a payee or amount is rejected before any rule applies', () => {
  const state = initialState();
  evolve(state, 0);
  const version = versionOf(state);
  assert.equal(screen(profile, { ...sheets[1], payee: '' }, version).decision, 'reject');
  assert.equal(screen(profile, { ...sheets[1], amount: null }, version).decision, 'reject');
});

test('content-key duplicates are a fixed batch gate the learner does not touch', () => {
  const a = { ...sheets[0], id: 'dup-a' };
  const b = { ...sheets[0], id: 'dup-b' };
  const c = { ...sheets[0], id: 'other', amount: 999 };
  assert.deepEqual(duplicateIds([a, b, c]).sort(), ['dup-a', 'dup-b']);
  assert.deepEqual(duplicateIds([a, c]), []);
});

test('reused task IDs and malformed inputs fail before the policy changes', () => {
  const state = initialState();
  const { feedback } = rounds[0];
  assert.throws(() => refine(profile, state, feedback, feedback), /已用于/);
  assert.deepEqual(state, initialState());
  evolve(state, 0);
  assert.throws(() => evolve(state, 0), /已用于/);
  assert.throws(() => blindEval(profile, state, feedback, ['H1']), /已用于/);
  assert.throws(() => validateSheets([sheets[0], sheets[0]]), /重复/);
  assert.throws(() => validateProfile({ companies: [] }), /companies/);
  assert.throws(() => validateSheets([{ sheet: sheets[0], expected: 'apply' }], true), /非法/);
});

test('one feedback example cannot promote a rule even if the selection likes it', () => {
  const state = initialState();
  const { feedback, selection } = rounds[0];
  assert.equal(refine(profile, state, feedback.slice(0, 1), selection).status, 'no_candidate');
  assert.equal(state.active, 'H0');
});
