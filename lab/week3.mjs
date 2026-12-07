import { readFile, writeFile } from 'node:fs/promises';
import { dev1, dev2, dev3, selections } from './cases.mjs';
import { evaluate } from './executor.mjs';
import { assess, initial, review, rollback, validateSplits, versionOf } from './refiner.mjs';

const [command, path, parameter, decision] = process.argv.slice(2);
if (!path || !['init', 'round', 'show', 'rollback'].includes(command)) {
  throw new Error('Usage: node lab/week3.mjs init|round|show|rollback <state.json> [round number|version] [accept|reject]');
}
const dev = [dev1, dev2, dev3];
validateSplits([...dev, ...selections]);
const state = command === 'init' ? initial() : JSON.parse(await readFile(path, 'utf8'));
const print = value => console.log(JSON.stringify(value, null, 2));
const save = (next, options = {}) => writeFile(path, `${JSON.stringify(next, null, 2)}\n`, options);
if (command === 'init') {
  await save(state, { flag: 'wx' });
  print(state);
} else if (command === 'round') {
  const i = Number(parameter) - 1;
  if (!dev[i]) throw new Error('Round must be 1, 2 or 3');
  if (state.history.some(row => row.proposal?.evidenceIds.some(id => dev[i].some(task => task.id === id)))) {
    throw new Error('Round already reviewed');
  }
  const candidate = await assess(state, dev[i], selections[i], { manualRule: i === 2 ? 'noQueue' : undefined });
  if (decision) await save(review(state, candidate, decision));
  print(candidate);
} else if (command === 'show') {
  const selected = versionOf(state, parameter);
  print({ selected, active: state.active, rows: await evaluate([...dev1, ...dev2], selected) });
} else {
  const updated = rollback(state, parameter);
  await save(updated);
  print(updated);
}
