import { evaluate, h0, rules, summarize } from './executor.mjs';

export const initial = () => ({ active: h0.id, versions: [h0], history: [] });
export function versionOf(state, id = state.active) {
  const version = state.versions.find(v => v.id === id);
  if (!version) throw new Error(`Unknown version: ${id}`);
  return version;
}

const supported = {
  request: { codes: ['cross_request'], gain: 'Fewer cross-request citations', risk: 'Target IDs might require alias resolution outside this fixture' },
  latest: { codes: ['wrong_cause', 'invalid_evidence'], gain: 'Use fresh root evidence', risk: 'Bad timestamps might choose a stale event outside this fixture' },
  noQueue: { codes: [], gain: 'Avoid citing obsolete queue events', risk: 'False abstention on genuine queue faults' },
};

export function proposalFor(parent, rule, evidenceIds) {
  if (!Object.hasOwn(rules, rule) || parent.rules.includes(rule) || new Set(evidenceIds).size < 2) throw new Error('Invalid candidate');
  const { gain, risk } = supported[rule];
  return { parent: parent.id, rule, target: 'supplemental_prompt', patch: rules[rule], evidenceIds, gain, risk };
}

export function propose(parent, traces) {
  for (const [rule, { codes }] of Object.entries(supported)) {
    if (parent.rules.includes(rule)) continue;
    const evidence = traces.filter(row => codes.includes(row.score.code)).map(row => row.id);
    if (new Set(evidence).size >= 2) return proposalFor(parent, rule, evidence);
  }
  throw new Error('No rule has two supporting failure traces');
}

export function validateSplits(groups) {
  const ids = new Set();
  const families = new Set();
  for (const group of groups) {
    const local = new Set();
    for (const row of group) {
      if (ids.has(row.id) || families.has(row.family)) throw new Error(`Fixture leakage: ${row.id} / ${row.family}`);
      ids.add(row.id);
      local.add(row.family);
    }
    for (const family of local) families.add(family);
  }
}

export async function assess(state, dev, selection, { manualRule } = {}) {
  const parent = versionOf(state);
  const traces = await evaluate(dev, parent);
  const proposal = manualRule ? proposalFor(parent, manualRule, dev.map(row => row.id)) : propose(parent, traces);
  const candidate = { id: `H${state.versions.length}`, rules: [...parent.rules, proposal.rule], parent: parent.id };
  const [before, after] = await Promise.all([evaluate(selection, parent), evaluate(selection, candidate)]);
  const regressions = after.filter((row, i) => before[i].score.ok && !row.score.ok).map(row => row.id);
  const newSevere = after.filter((row, i) => row.score.severe && !before[i].score.severe).map(row => row.id);
  const scores = { before: summarize(before), after: summarize(after) };
  const eligible = scores.after.passed > scores.before.passed && !regressions.length && !newSevere.length;
  return { proposal, candidate, scores, eligible, regressions, newSevere, traces, before, after };
}

export function review(state, assessment, decision) {
  if (assessment.proposal.parent !== state.active || !['accept', 'reject'].includes(decision)) throw new Error('Invalid review');
  if (decision === 'accept' && !assessment.eligible) throw new Error('Candidate did not pass selection');
  const accepted = decision === 'accept';
  return { active: accepted ? assessment.candidate.id : state.active,
    versions: accepted ? [...state.versions, assessment.candidate] : state.versions,
    history: [...state.history, { decision, ...assessment }] };
}

export function rollback(state, id) {
  const target = versionOf(state, id);
  return { ...state, active: target.id, history: [...state.history, { decision: 'rollback', from: state.active, to: target.id }] };
}
