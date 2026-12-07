import assert from 'node:assert/strict';
import test from 'node:test';
import { dev1, fixture } from './cases.mjs';
import { evaluate, h0, mock, summarize } from './executor.mjs';
import { contextRun, retry } from './strategies.mjs';

test('feedback and second-look arms share the same first answer and budget', async () => {
  const first = await evaluate(dev1, h0);
  const control = await retry(dev1, mock, false, first);
  const treatment = await retry(dev1, mock, true, first);
  assert.equal(summarize(control).calls, 9);
  assert.equal(summarize(treatment).calls, 9);
  assert.equal(summarize(control).passed, 3);
  assert.equal(summarize(treatment).passed, 6);
  assert.equal(control[0].attempts[1].request.prior, treatment[0].attempts[1].request.prior);
  assert(!treatment[0].attempts[1].request.critique.includes(dev1[0].expected.evidence_ids[0]));
});

test('limited parent view excludes a neighbor; child can recover evidence beyond the first slice', async () => {
  const task = fixture('scope', 'chunk-boundary', [['r2', 'tls', 0], ...[1, 2, 3, 4].map(ts => ['r1', '503', ts]), ['r1', 'db_pool', 5]], 5);
  assert.equal((await contextRun([task], h0, mock, 'filter'))[0].score.code, 'false_abstention');
  const [row] = await contextRun([task], h0, mock, 'child');
  assert.equal(row.attempts.length, 2);
  const parent = row.attempts[1].request;
  assert.equal(parent.input.events.length, 4);
  assert(parent.input.events.every(e => e.request === task.input.request));
  assert.deepEqual(parent.related.map(e => e.id), task.expected.evidence_ids);
  assert.equal(row.score.ok, true);
});
