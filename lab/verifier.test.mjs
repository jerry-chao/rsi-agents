import assert from 'node:assert/strict';
import test from 'node:test';
import { dev1, fixture } from './cases.mjs';
import { grade } from './verifier.mjs';
import { evaluate, h0, summarize } from './executor.mjs';

const [cross, absent] = dev1;
test('verifier accepts equivalence, requires root evidence and rejects cross-request citations', () => {
  const { cause, evidence_ids: [root] } = cross.expected;
  const [neighbor, , symptom] = cross.input.events;
  assert.equal(grade(cross, { cause, evidence_ids: [symptom.id, root] }).code, 'pass');
  assert.equal(grade(cross, { cause, evidence_ids: [symptom.id] }).code, 'invalid_evidence');
  assert.equal(grade(cross, { cause, evidence_ids: [root, neighbor.id] }).code, 'cross_request');
  assert.equal(grade(cross, { cause, evidence_ids: [root, root] }).code, 'schema');
  assert.equal(grade(cross, null).code, 'schema');
});
test('verifier handles abstention and rejects a valid but stale root', () => {
  assert.equal(grade(absent, absent.expected).code, 'pass');
  assert.equal(grade(cross, absent.expected).code, 'false_abstention');
  const unordered = fixture('unit', 'unordered', [['r1', 'tls', 2], ['r1', 'db_pool', 1], ['r1', '503', 3]], 0);
  assert.equal(grade(unordered, unordered.expected).code, 'pass');
  assert.equal(grade(unordered, { cause: 'db_pool', evidence_ids: ['unit-2'] }).code, 'wrong_cause');
});
test('H0 is reproducible and separates content, timeout and execution failures', async () => {
  const rows = await evaluate(dev1, h0);
  assert.equal(summarize(rows).passed, 3);
  assert.equal(summarize(rows).severe, 3);
  assert.equal(rows[0].attempts[0].request.expected, undefined);
  const code = async execute => (await evaluate([cross], h0, execute))[0].score.code;
  assert.equal(await code(() => ({ raw: 'not json', tokens: null })), 'schema');
  assert.equal(await code(() => { throw new Error('http'); }), 'execution_error');
  assert.equal(await code(() => { throw new DOMException('deadline', 'TimeoutError'); }), 'timeout');
});
