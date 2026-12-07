import { readFile } from 'node:fs/promises';
import { dev1, dev2, dev3, selections } from './cases.mjs';
import { mock, summarize } from './executor.mjs';
import { holdout } from './holdout.mjs';
import { versionOf, validateSplits } from './refiner.mjs';
import { contextRun } from './strategies.mjs';

const [, , path] = process.argv;
if (!path) throw new Error('Usage: node lab/week4.mjs <reviewed-state.json>');
const state = JSON.parse(await readFile(path, 'utf8'));
validateSplits([dev1, dev2, dev3, ...selections, holdout]);
const reviews = state.history.filter(entry => entry.proposal);
if (JSON.stringify(reviews.map(({ proposal, decision }) => [proposal.rule, decision])) !==
    JSON.stringify([['request', 'accept'], ['latest', 'accept'], ['noQueue', 'reject']])) {
  throw new Error('Finish the Week 3 accept/accept/reject protocol first');
}
function paired(baseline, candidate) {
  const result = { wins: [], losses: [], ties: [], newSevere: [] };
  for (const [i, row] of candidate.entries()) {
    const prior = baseline[i];
    result[row.score.ok === prior.score.ok ? 'ties' : row.score.ok ? 'wins' : 'losses'].push(row.id);
    if (row.score.severe && !prior.score.severe) result.newSevere.push(row.id);
  }
  return result;
}
const groups = {};
for (const [id, mode] of [['H0', 'direct'], ['H1', 'direct'], ['H2', 'direct'], ['H0', 'child'], ['H2', 'child']]) {
  const rows = await contextRun(holdout, versionOf(state, id), mock, mode);
  groups[`${id}/${mode}`] = { summary: summarize(rows), rows };
}
const compare = (a, b) => paired(groups[a].rows, groups[b].rows);
const comparisons = {
  firstRound: compare('H0/direct', 'H1/direct'), secondRound: compare('H1/direct', 'H2/direct'),
  contextOnly: compare('H0/direct', 'H0/child'), combined: compare('H0/direct', 'H2/child'),
  contextOnH2: compare('H2/direct', 'H2/child'),
};
const learning = state.history.filter(entry => entry.proposal).map(({ proposal, decision, traces, before, after }) => ({
  rule: proposal.rule, decision, ...summarize([...traces, ...before, ...after]), proposerCalls: 0,
}));
console.log(JSON.stringify({ executor: 'deterministic-mock', maxCallsPerTask: 2, groups, comparisons, learning }, null, 2));
