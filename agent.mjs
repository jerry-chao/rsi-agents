// The fixed registry extracts review cues, not facts about employment terms.
const cues = {
  presales: ['售前', '商机拓展'],
  heavy_oncall: ['每周夜间值班', '夜间轮值', '7×24 轮值'],
  onsite: ['驻场', '派驻'],
};
const decisions = ['shortlist', 'review', 'skip'];

function normalize(value) {
  return value.normalize('NFKC').toLowerCase().trim();
}

function find(lines, terms) {
  return terms.flatMap((term) => {
    const line = lines.find((line) => normalize(line).includes(normalize(term)));
    return line === undefined ? [] : [{ term, line }];
  });
}

export function validateProfile(profile) {
  for (const key of ['allowedCities', 'targetTerms']) {
    const values = profile?.[key];
    if (!Array.isArray(values) || !values.length || values.some((v) => typeof v !== 'string' || !v.trim())) {
      throw new Error(`profile.${key} 必须是非空字符串数组`);
    }
  }
}

export function validateJobs(rows, labeled = false) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('岗位数据必须是非空 JSON 数组');
  const ids = new Set();
  for (const row of rows) {
    const job = labeled ? row?.job : row;
    if (!job || !['id', 'title', 'description'].every((key) => typeof job[key] === 'string' && job[key].trim()) ||
        (job.city != null && typeof job.city !== 'string')) {
      throw new Error('岗位必须有非空字符串 id、title、description；city 可省略');
    }
    if (ids.has(job.id)) throw new Error(`重复的岗位 ID：${job.id}`);
    ids.add(job.id);
    if (labeled && !decisions.includes(row.expected)) throw new Error(`非法决策标签：${job.id}`);
  }
  return ids;
}

export function screen(profile, job, version) {
  const lines = [job.title, ...job.description.split(/\r?\n/)].filter((line) => line.trim());
  const skillEvidence = find(lines, profile.targetTerms);
  const cueEvidence = Object.fromEntries(Object.entries(cues).map(([id, terms]) => [id, find(lines, terms)]));
  const hit = version.rules.find((id) => cueEvidence[id].length);
  const result = (decision, reason, evidence = []) => ({
    id: job.id, title: job.title, city: job.city?.trim() || null, version: version.id, decision, reason, evidence,
  });
  if (!job.city?.trim()) return result('review', '工作地点未知，请确认城市或远程政策');
  if (!profile.allowedCities.some((city) => normalize(city) === normalize(job.city))) {
    return result('skip', '工作地点不在候选人允许范围内');
  }
  if (!skillEvidence.length) return result('review', 'JD 未出现配置的目标方向线索');
  if (hit) return result('review', `待核实偏好：${hit}`, cueEvidence[hit]);
  return result('shortlist', '地点符合，且 JD 出现目标方向线索；未核验个人资历', skillEvidence);
}

export function initialState() {
  return { active: 'H0', versions: [{ id: 'H0', parent: null, rules: [] }], history: [] };
}

export function versionOf(state, id = state.active) {
  const version = state.versions.find((item) => item.id === id);
  if (!version) throw new Error(`未知版本：${id}`);
  return version;
}

export function evaluate(profile, labeled, version) {
  const rows = labeled.map(({ job, expected }) => {
    const { decision, reason } = screen(profile, job, version);
    return { id: job.id, expected, decision, correct: decision === expected, reason };
  });
  return { version: version.id, correct: rows.filter((row) => row.correct).length, total: rows.length, rows };
}

function seenIds(state) {
  return new Set(state.history.flatMap((entry) => [...(entry.feedbackIds ?? []), ...(entry.selectionIds ?? [])]));
}

function ensureFresh(ids, used) {
  for (const id of ids) if (used.has(id)) throw new Error(`岗位 ${id} 已用于其他批次或数据划分`);
}

export function refine(profile, state, feedback, selection) {
  const feedbackIds = validateJobs(feedback, true);
  const selectionIds = validateJobs(selection, true);
  const used = seenIds(state);
  ensureFresh(feedbackIds, used);
  ensureFresh(selectionIds, new Set([...used, ...feedbackIds]));

  const parent = versionOf(state);
  // Propose using feedback only. The candidate is a bounded, review-only rule.
  const remaining = feedback.filter(({ job }) => screen(profile, job, parent).decision === 'shortlist');
  const candidates = Object.entries(cues).flatMap(([rule, terms]) => {
    if (parent.rules.includes(rule)) return [];
    const matching = remaining.filter(({ job }) => find([job.title, job.description], terms).length);
    const positive = matching.filter(({ expected }) => expected === 'review');
    if (positive.length < 2 || matching.length !== positive.length) return [];
    return [{ rule, evidenceIds: positive.map(({ job }) => job.id) }];
  }).sort((a, b) => b.evidenceIds.length - a.evidenceIds.length || a.rule.localeCompare(b.rule));

  const proposal = candidates[0];
  const entry = { type: 'refine', parent: parent.id, feedbackIds: [...feedbackIds], selectionIds: [...selectionIds] };
  if (!proposal) {
    Object.assign(entry, { status: 'no_candidate', reason: '没有至少两条一致反馈支持的候选规则' });
  } else {
    const candidate = { id: `H${state.versions.length}`, parent: parent.id, rules: [...parent.rules, proposal.rule] };
    const before = evaluate(profile, selection, parent);
    const after = evaluate(profile, selection, candidate);
    const regressions = before.rows.filter((row, i) => row.correct && !after.rows[i].correct).map(({ id }) => id);
    const accepted = after.correct > before.correct && regressions.length === 0;
    Object.assign(entry, { proposal, before: before.correct, after: after.correct, total: before.total, regressions,
      status: accepted ? 'accepted' : 'rejected' });
    if (accepted) {
      entry.version = candidate.id;
      state.versions.push(candidate);
      state.active = candidate.id;
    }
  }
  state.history.push(entry);
  return entry;
}

export function blindEval(profile, state, labeled, versions) {
  ensureFresh(validateJobs(labeled, true), seenIds(state));
  const results = versions.map((id) => evaluate(profile, labeled, versionOf(state, id)));
  const pairs = results.slice(1).map((current, i) => {
    const previous = results[i];
    const wins = current.rows.filter((row, j) => row.correct && !previous.rows[j].correct).length;
    const losses = current.rows.filter((row, j) => !row.correct && previous.rows[j].correct).length;
    return { baseline: previous.version, candidate: current.version, wins, losses, ties: current.total - wins - losses };
  });
  return { results, pairs };
}

export function rollback(state, target) {
  versionOf(state, target);
  if (target !== state.active) {
    state.history.push({ type: 'rollback', from: state.active, to: target });
    state.active = target;
  }
  return state.active;
}
