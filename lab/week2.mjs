import { dev1, fixture } from './cases.mjs';
import { configuredExecutor, evaluate, h0, summarize } from './executor.mjs';
import { contextRun, retry } from './strategies.mjs';
const { execute, model } = configuredExecutor();
const first = await evaluate(dev1, h0, execute);
const contextCases = [...dev1, fixture('context-1', 'chunk-boundary', [
  ['r2', 'tls', 0], ...[1, 2, 3, 4].map(ts => ['r1', 'heartbeat', ts]), ['r1', 'queue_full', 5],
], 5)];
const groups = { first, control: await retry(dev1, execute, false, first), feedback: await retry(dev1, execute, true, first) };
for (const mode of ['direct', 'filter', 'child']) groups[mode] = await contextRun(contextCases, h0, execute, mode);
console.log(JSON.stringify({ model, maxCallsPerTask: 2, groups: Object.fromEntries(Object.entries(groups).map(([name, rows]) =>
  [name, { summary: summarize(rows), rescued: rows.filter(row => row.firstScore && !row.firstScore.ok && row.score.ok).length, rows }])) }, null, 2));
