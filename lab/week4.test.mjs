import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = (...args) => JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8' }));

test('reviewed scope survives restarts, fresh state stays clean, rollback and holdout are separately observable', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rsi-week4-'));
  try {
    const state = join(dir, 'learned.json');
    const fresh = join(dir, 'fresh.json');
    run('lab/week3.mjs', 'init', state);
    run('lab/week3.mjs', 'round', state, '1', 'accept');
    run('lab/week3.mjs', 'round', state, '2', 'accept');
    run('lab/week3.mjs', 'round', state, '3', 'reject');
    const chosen = path => run('lab/week3.mjs', 'show', path);
    const after = chosen(state);
    assert.equal(after.active, 'H2');
    assert.equal(after.rows.find(row => row.id === 'd2-1').score.ok, true);
    run('lab/week3.mjs', 'init', fresh);
    assert.equal(chosen(fresh).active, 'H0');
    assert.equal(chosen(fresh).rows.find(row => row.id === 'd2-1').score.ok, false);
    run('lab/week3.mjs', 'rollback', state, 'H1');
    assert.equal(chosen(state).active, 'H1');
    assert.equal(chosen(state).rows.find(row => row.id === 'd2-1').score.ok, false);
    const snapshot = readFileSync(state, 'utf8');
    const result = run('lab/week4.mjs', state);
    assert.equal(readFileSync(state, 'utf8'), snapshot);
    assert.deepEqual(Object.values(result.groups).map(({ summary }) => summary.passed), [6, 9, 12, 8, 11]);
    assert.deepEqual(result.comparisons.secondRound.wins, ['t3', 't4', 't8']);
    assert.deepEqual(result.comparisons.contextOnH2.losses, ['t10']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
