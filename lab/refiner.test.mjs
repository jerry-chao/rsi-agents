import assert from 'node:assert/strict';
import test from 'node:test';
import { dev1, dev2, dev3, selections } from './cases.mjs';
import { assess, initial, proposalFor, review, rollback, validateSplits, versionOf } from './refiner.mjs';

test('manual first hypothesis matches the failure-driven proposal; selection cannot change active policy', async () => {
  const state = initial();
  const proposal = await assess(state, dev1, selections[0]);
  assert.deepEqual(proposal.proposal, proposalFor(versionOf(state), 'request', ['d1-1', 'd1-2', 'd1-5']));
  assert.equal(proposal.eligible, true);
  assert.equal(state.active, 'H0');
  assert(proposal.proposal.evidenceIds.every(id => id.startsWith('d1-')));
});

test('two reviewed rounds, rejected candidate, and faithful rollback after deserialize', async () => {
  const start = initial();
  const h1 = review(start, await assess(start, dev1, selections[0]), 'accept');
  const round2 = await assess(h1, dev2, selections[1]);
  assert(round2.traces.every(row => row.version === 'H1'));
  const h2 = review(h1, round2, 'accept');
  const regression = await assess(h2, dev3, selections[2], { manualRule: 'noQueue' });
  assert.deepEqual(regression.regressions, ['v3-1']);
  assert.throws(() => review(h2, regression, 'accept'), /did not pass/);
  const rejected = review(h2, regression, 'reject');
  const reverted = rollback(JSON.parse(JSON.stringify(rejected)), 'H1');
  assert.deepEqual(versionOf(reverted).rules, ['request']);
  assert.deepEqual(versionOf(reverted, 'H2').rules, ['request', 'latest']);
  assert.deepEqual(reverted.history.map(x => x.decision), ['accept', 'accept', 'reject', 'rollback']);
});

test('split check rejects shared family even when case IDs differ', () => {
  assert.doesNotThrow(() => validateSplits([dev1, dev2, dev3, ...selections]));
  assert.throws(() => validateSplits([dev1, [{ ...dev1[0], id: 'other' }]]), /leakage/);
});
