import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { blindEval, initialState, refine, rollback, screen, validateProfile, validateSheets, versionOf } from './agent.mjs';
import {
  adapterBlindEval, adapterRefine, adapterRollback, adapterVersionOf, evaluateCases,
  initialAdapterState, oneShotAdapters,
} from './formats.mjs';
import { profile, rounds, sheets, test } from './fixtures.mjs';
import { blind as formatBlind, select as formatSelect, teach as formatTeach } from './format-fixtures.mjs';
import { p1Blind, p1Select, p1Teach, p1ExtractExpected } from './p1-fixtures.mjs';
import { gradeExtract } from './p1.mjs';
import { runHandoffDemo, validateHandoffPackage } from './handoff.mjs';
import { handoffCases } from './handoff-fixtures.mjs';

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL('.', import.meta.url));

const help = `Usage (from this directory):
  node cli.mjs demo
  node cli.mjs format-demo
  node cli.mjs p1-demo
  node cli.mjs handoff-demo
  node cli.mjs handoff-check <package.json>
  node cli.mjs fixtures <new-directory>
  node cli.mjs format-fixtures <new-directory>
  node cli.mjs init <profile.json> <new-state.json>
  node cli.mjs screen <state.json> <sheets.json>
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

function formatDemo() {
  const state = initialAdapterState();
  const iterations = formatTeach.map((sheetCase, i) => adapterRefine(state, [sheetCase], [formatSelect[i]]));
  const blind = adapterBlindEval(state, formatBlind, state.versions.map(({ id }) => id));
  const oneShot = oneShotAdapters(formatTeach);
  const oneShotBlind = evaluateCases(formatBlind, oneShot);
  const before = evaluateCases([formatBlind[1]], adapterVersionOf(state).adapters);
  adapterRollback(state, 'A1');
  return {
    iterations, blind,
    oneShotControl: { adapters: Object.keys(oneShot), blind: oneShotBlind.rows.map(({ id, status }) => ({ id, status })) },
    rollbackExample: { case: formatBlind[1].id, before: before.rows[0].status, after: evaluateCases([formatBlind[1]], adapterVersionOf(state).adapters).rows[0].status },
  };
}

async function p1Demo() {
  const python = process.env.RSI_PYTHON || resolve(ROOT, '..', 'general-agents/skills/payment-notice/.deps/.venv/bin/python');
  const writer = join(ROOT, 'tools', 'write_statement.py');
  const extract = resolve(ROOT, '..', 'general-agents/skills/payment-notice/scripts/extract_records.py');
  const work = await mkdtemp(join(tmpdir(), 'rsi-p1-'));
  const ccbPath = join(work, 'ccb.xls');
  const cmbPath = join(work, 'cmb.xlsx');
  const specPath = join(work, 'spec.json');
  const recordsPath = join(work, 'records.json');
  await writeFile(specPath, json([
    { path: ccbPath, kind: 'xls', cells: p1Teach[0].sheet.cells },
    { path: cmbPath, kind: 'xlsx', cells: p1Teach[1].sheet.cells },
  ]));
  await run(python, [writer, '--spec', specPath]);
  await run(python, [extract, '--in', ccbPath, '--in', cmbPath, '--out', recordsPath]);
  const extracted = await read(recordsPath);

  const state = initialAdapterState();
  const iterations = p1Teach.map((sheetCase, i) => adapterRefine(state, [sheetCase], [p1Select[i]]));
  const blind = adapterBlindEval(state, p1Blind, state.versions.map(({ id }) => id));
  return {
    inputs: [ccbPath, cmbPath],
    extract: { summary: extracted.summary, grade: gradeExtract(extracted, p1ExtractExpected) },
    format: {
      iterations: iterations.map(({ status, proposal, before, after, regressions }) => ({
        status, families: Object.keys(proposal ?? {}), before, after, regressions,
      })),
      blind: blind.results.map(({ version, correct, total, rows }) => ({
        version, correct, total, rows: rows.map(({ id, status }) => ({ id, status })),
      })),
      pairs: blind.pairs,
    },
  };
}

function demo() {
  const state = initialState();
  const iterations = rounds.map(({ feedback, selection }) => refine(profile, state, feedback, selection));
  const blind = blindEval(profile, state, test, state.versions.map(({ id }) => id));
  const before = screen(profile, sheets[1], versionOf(state));
  rollback(state, 'H1');
  return { iterations, blind, rollbackExample: { before, after: screen(profile, sheets[1], versionOf(state)) } };
}

async function main([command, ...args]) {
  const arities = { demo: 0, 'format-demo': 0, 'p1-demo': 0, 'handoff-demo': 0, 'handoff-check': 1, fixtures: 1, 'format-fixtures': 1, init: 2, screen: 2, refine: 3, rollback: 2 };
  if (!command || command === '--help') return help;
  if (command === 'eval' ? args.length < 3 : !Object.hasOwn(arities, command) || args.length !== arities[command]) {
    throw new Error(help);
  }
  const [first, second, third] = args;
  if (command === 'demo') return demo();
  if (command === 'format-demo') return formatDemo();
  if (command === 'p1-demo') return p1Demo();
  if (command === 'handoff-demo') return runHandoffDemo(handoffCases);
  if (command === 'handoff-check') return validateHandoffPackage(await read(first));
  if (command === 'format-fixtures') {
    await mkdir(first);
    const files = { 'ccb-teach': formatTeach[0], 'ccb-select': formatSelect[0], 'ccb-blind': formatBlind[0],
      'icbc-teach': formatTeach[1], 'icbc-select': formatSelect[1], 'icbc-blind': formatBlind[1],
      'bocom-blind': formatBlind[2] };
    await Promise.all(Object.entries(files).map(([name, data]) => create(join(first, `${name}.json`), data)));
    return { directory: first, files: Object.keys(files) };
  }
  if (command === 'fixtures') {
    await mkdir(first);
    const files = { profile, sheets, test };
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
    const state = { ...initialState(), profile: { companies: profile.companies, subjects: profile.subjects, master: profile.master } };
    await create(second, state);
    return { path: second, active: state.active };
  }
  const state = await read(first);
  validateProfile(state.profile);
  if (command === 'screen') {
    const sheets = await read(second);
    validateSheets(sheets);
    return sheets.map((sheet) => screen(state.profile, sheet, versionOf(state)));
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
