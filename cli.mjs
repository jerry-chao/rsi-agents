import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { blindEval, initialState, refine, rollback, screen, validateJobs, validateProfile, versionOf } from './agent.mjs';
import { jobs, profile, rounds, test } from './fixtures.mjs';

const help = `Usage (from this directory):
  node cli.mjs demo
  node cli.mjs fixtures <new-directory>
  node cli.mjs init <profile.json> <new-state.json>
  node cli.mjs screen <state.json> <jobs.json>
  node cli.mjs refine <state.json> <feedback.json> <selection.json>
  node cli.mjs eval <state.json> <test.json> <version> [<version> ...]
  node cli.mjs rollback <state.json> <version>`;
const read = async (path) => JSON.parse(await readFile(path, 'utf8'));
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const create = (path, value) => writeFile(path, json(value), { flag: 'wx' });

async function save(path, value) {
  const temp = `${path}.${randomUUID()}.tmp`;
  await create(temp, value);
  try {
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}

function demo() {
  const state = initialState();
  const iterations = rounds.map(({ feedback, selection }) => refine(profile, state, feedback, selection));
  const blind = blindEval(profile, state, test, state.versions.map(({ id }) => id));
  const before = screen(profile, jobs[1], versionOf(state));
  rollback(state, 'H1');
  return { iterations, blind, rollbackExample: { before, after: screen(profile, jobs[1], versionOf(state)) } };
}

async function main([command, ...args]) {
  const arities = { demo: 0, fixtures: 1, init: 2, screen: 2, refine: 3, rollback: 2 };
  if (!command || command === '--help') return help;
  if (command === 'eval' ? args.length < 3 : !Object.hasOwn(arities, command) || args.length !== arities[command]) {
    throw new Error(help);
  }
  const [first, second, third] = args;
  if (command === 'demo') return demo();
  if (command === 'fixtures') {
    await mkdir(first);
    const files = { profile, jobs, test };
    for (const [i, round] of rounds.entries()) {
      files[`feedback-${i + 1}`] = round.feedback;
      files[`selection-${i + 1}`] = round.selection;
    }
    await Promise.all(Object.entries(files).map(([name, data]) => create(join(first, `${name}.json`), data)));
    return { directory: first, files: Object.keys(files) };
  }
  if (command === 'init') {
    const profile = await read(first);
    validateProfile(profile);
    const state = { ...initialState(), profile: { allowedCities: profile.allowedCities, targetTerms: profile.targetTerms } };
    await create(second, state);
    return { path: second, active: state.active };
  }
  const state = await read(first);
  validateProfile(state.profile);
  if (command === 'screen') {
    const jobs = await read(second);
    validateJobs(jobs);
    return jobs.map((job) => screen(state.profile, job, versionOf(state)));
  }
  if (command === 'eval') return blindEval(state.profile, state, await read(second), args.slice(2));
  if (command === 'refine') {
    const feedback = await read(second);
    const selection = await read(third);
    const entry = refine(state.profile, state, feedback, selection);
    await save(first, state);
    return entry;
  }
  const active = rollback(state, second);
  await save(first, state);
  return { active };
}

try {
  const result = await main(process.argv.slice(2));
  process.stdout.write(typeof result === 'string' ? `${result}\n` : json(result));
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
