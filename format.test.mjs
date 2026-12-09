import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  adapterBlindEval, adapterRefine, adapterRollback, adapterVersionOf, evaluateCases,
  gradeFormat, induceAdapters, initialAdapterState, oneShotAdapters, validateAdapter,
} from './formats.mjs';
import {
  bocomBlind, blind, ccbBlind, ccbSelect, ccbTeach, icbcBlind, icbcSelect, icbcTeach, select, teach,
} from './format-fixtures.mjs';

function evolve(state, i) {
  return adapterRefine(state, [teach[i]], [select[i]]);
}

test('induction finds a passing adapter for each new layout', () => {
  const ccb = induceAdapters(ccbTeach).find((adapter) => gradeFormat(ccbTeach, adapter).status === 'pass');
  const icbc = induceAdapters(icbcTeach).find((adapter) => gradeFormat(icbcTeach, adapter).status === 'pass');
  assert.ok(ccb);
  assert.ok(icbc);
  assert.equal(ccb.headerRow, 0);
  assert.equal(icbc.headerRow, 1);
  assert.equal(ccb.transforms.amount, 'plain');
  assert.equal(icbc.transforms.amount, 'negative');
  assert.equal(icbc.transforms.date, 'compact');
  const adapters = oneShotAdapters(teach);
  assert.deepEqual(Object.keys(adapters), ['ccb', 'icbc']);
  for (const row of evaluateCases([ccbSelect, icbcSelect], adapters).rows) assert.equal(row.status, 'pass');
});

test('graded decisions depend on answers and totals, not on inducer annotations', () => {
  const adapter = oneShotAdapters(teach).ccb;
  const withoutAnnotations = { ...ccbBlind, rows: undefined };
  assert.equal(gradeFormat(withoutAnnotations, adapter).status, 'pass');
  const tampered = { ...ccbBlind, summary: { ...ccbBlind.summary, fee: 999 } };
  assert.equal(gradeFormat(tampered, adapter).status, 'total_mismatch');
  assert.equal(gradeFormat(ccbBlind, null).status, 'no_adapter');
});

test('a wrong column fails the balance-chain hard gate instead of guessing', () => {
  const adapter = oneShotAdapters(teach).ccb;
  const corrupt = { ...adapter, fields: { ...adapter.fields, amount: adapter.fields.balance } };
  assert.doesNotThrow(() => validateAdapter(corrupt));
  assert.equal(gradeFormat(ccbBlind, corrupt).status, 'balance_chain_failed');
});

test('two accepted format evolutions improve held-out families; unseen family stays failed', () => {
  const state = initialAdapterState();
  const outcomes = teach.map((_, i) => evolve(state, i));
  assert.deepEqual(outcomes.map(({ status }) => status), ['accepted', 'accepted']);
  assert.deepEqual(Object.keys(adapterVersionOf(state).adapters), ['ccb', 'icbc']);
  const report = adapterBlindEval(state, blind, ['A0', 'A1', 'A2']);
  assert.deepEqual(report.results.map(({ correct }) => correct), [0, 1, 2]);
  assert.deepEqual(report.results[2].rows.map(({ status }) => status), ['pass', 'pass', 'no_adapter']);
  assert.deepEqual(report.pairs.map(({ wins, losses }) => [wins, losses]), [[1, 0], [1, 0]]);
});

test('one-shot induction is a control: same blind result, no iterative advantage', () => {
  const state = initialAdapterState();
  const candidate = oneShotAdapters(teach);
  assert.equal(evaluateCases(select, candidate).correct, 2);
  assert.deepEqual(oneShotAdapters(teach).ccb, adapterVersionOf({ ...state, versions: [...state.versions, { id: 'A1', adapters: candidate }] }, 'A1').adapters.ccb);
  const result = evaluateCases(blind, candidate);
  assert.deepEqual(result.rows.map(({ correct }) => correct), [true, true, false]);
});

test('rollback switches the active adapter set without deleting versions', () => {
  const state = initialAdapterState();
  evolve(state, 0);
  evolve(state, 1);
  assert.equal(adapterRollback(state, 'A1'), 'A1');
  assert.equal(evaluateCases([icbcBlind], adapterVersionOf(state).adapters).correct, 0);
  assert.equal(evaluateCases([ccbBlind], adapterVersionOf(state).adapters).correct, 1);
  assert.deepEqual(Object.keys(adapterVersionOf(state, 'A2').adapters), ['ccb', 'icbc']);
  assert.deepEqual(state.history.at(-1), { type: 'adapter_rollback', from: 'A2', to: 'A1' });
});

test('reused format cases cannot be promoted twice', () => {
  const state = initialAdapterState();
  evolve(state, 0);
  assert.throws(() => evolve(state, 0), /已用于/);
  assert.throws(() => adapterBlindEval(state, [ccbTeach], ['A1']), /已用于/);
  assert.deepEqual(adapterVersionOf(state).adapters.ccb.headerRow, 0);
});
