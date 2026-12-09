import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  adapterBlindEval, adapterRefine, adapterRollback, adapterVersionOf, gradeFormat,
  initialAdapterState, oneShotAdapters,
} from './formats.mjs';
import { p1Blind, p1ExtractExpected, p1Select, p1Teach } from './p1-fixtures.mjs';
import { gradeExtract } from './p1.mjs';

const extracted = {
  ok: true,
  summary: { ...p1ExtractExpected.summary },
  records: p1ExtractExpected.records.map((row) => ({ ...row })),
  incomes: p1ExtractExpected.incomes.map((row) => ({ ...row })),
  excluded: {
    fees: p1ExtractExpected.excluded.fees.map((row) => ({ ...row })),
    taxes: [],
  },
};

test('extract replay grade accepts the frozen record contract', () => {
  assert.equal(gradeExtract(extracted, p1ExtractExpected).status, 'pass');
  const changed = { ...extracted, summary: { ...extracted.summary, payments: 4 } };
  assert.equal(gradeExtract(changed, p1ExtractExpected).status, 'extract_mismatch');
  const missing = { ...extracted, records: extracted.records.slice(0, 2) };
  assert.equal(gradeExtract(missing, p1ExtractExpected).status, 'extract_mismatch');
  assert.equal(gradeExtract({ ok: false }, p1ExtractExpected).status, 'extract_failed');
});

test('desensitized real layouts induce passing adapters for both banks', () => {
  const ccb = oneShotAdapters([p1Teach[0]])['ccb-real'];
  const cmb = oneShotAdapters([p1Teach[1]])['cmb-real'];
  assert.ok(ccb && cmb);
  assert.equal(ccb.headerRow, 0);
  assert.equal(cmb.headerRow, 12);
  assert.equal(ccb.transforms.date, 'compact_time');
  assert.equal(cmb.transforms.date, 'plain');
  assert.equal(ccb.fields.credit, 4);
  assert.equal(cmb.fields.credit, 8);
  for (const [sheetCase, adapter] of [[p1Teach[0], ccb], [p1Teach[1], cmb], [p1Blind[0], ccb], [p1Blind[1], cmb]]) {
    assert.equal(gradeFormat(sheetCase, adapter).status, 'pass', sheetCase.id);
  }
});

test('P1 versions evolve from the two real input formats and can be rolled back', () => {
  const state = initialAdapterState();
  const outcomes = p1Teach.map((sheetCase, i) => adapterRefine(state, [sheetCase], [p1Select[i]]));
  assert.deepEqual(outcomes.map(({ status }) => status), ['accepted', 'accepted']);
  assert.deepEqual(Object.keys(adapterVersionOf(state).adapters), ['ccb-real', 'cmb-real']);
  const report = adapterBlindEval(state, p1Blind, ['A0', 'A1', 'A2']);
  assert.deepEqual(report.results.map(({ correct }) => correct), [0, 1, 2]);
  assert.deepEqual(report.pairs.map(({ wins, losses }) => [wins, losses]), [[1, 0], [1, 0]]);
  assert.equal(adapterRollback(state, 'A1'), 'A1');
  assert.deepEqual(Object.keys(adapterVersionOf(state).adapters), ['ccb-real']);
  assert.deepEqual(Object.keys(adapterVersionOf(state, 'A2').adapters), ['ccb-real', 'cmb-real']);
});
