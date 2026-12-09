// Deterministic payment-intake policy learner.
//
// The fixed base is the gate order below plus the rule registry. A learned
// version is only a list of rule ids, and a rule may only downgrade
// accept -> review: it can never reject a sheet, invent a paying company, fill a
// missing field, or move money. That bounded shape is what makes promotion,
// rejection and rollback comparable across versions.

const decisions = ['accept', 'review', 'reject'];

// Candidate rules. Each is a predicate over one payment sheet plus the frozen
// profile, with the human-readable reason and the evidence it can cite.
export const RULES = {
  payee_not_master: {
    reason: '收款人不在主数据，开户行或账号需人工确认',
    test: (sheet, profile) => Boolean(String(sheet.payee ?? '').trim()) && !profile.master?.[String(sheet.payee).trim()],
    evidence: (sheet) => [{ rule: 'payee_not_master', payee: sheet.payee }],
  },
  account_missing: {
    reason: '缺少收款人账号',
    test: (sheet) => !String(sheet.account ?? '').trim(),
    evidence: () => [{ rule: 'account_missing' }],
  },
  subject_unknown: {
    reason: '会计科目不在既定的 10 项内',
    test: (sheet, profile) => Boolean(String(sheet.subject ?? '').trim()) &&
      !(profile.subjects ?? []).includes(String(sheet.subject).trim()),
    evidence: (sheet) => [{ rule: 'subject_unknown', subject: sheet.subject }],
  },
  amount_mismatch: {
    reason: 'Sheet 名里的金额与本次付款金额不一致',
    test: (sheet) => {
      const hit = /￥\s*([\d,]+(?:\.\d+)?)/.exec(String(sheet.sheetName ?? ''));
      return Boolean(hit) && Number(hit[1].replace(/,/g, '')) !== sheet.amount;
    },
    evidence: (sheet) => [{ rule: 'amount_mismatch', sheetName: sheet.sheetName }],
  },
  company_conflict: {
    reason: '主数据主体与申请人选择的主体不一致（可能是公司间付款，需确认）',
    test: (sheet, profile) => {
      const master = profile.master?.[String(sheet.payee ?? '').trim()];
      return Boolean(master?.company && sheet.company && master.company !== sheet.company);
    },
    evidence: (sheet, profile) => [{
      rule: 'company_conflict',
      declared: sheet.company,
      master: profile.master?.[String(sheet.payee ?? '').trim()]?.company,
    }],
  },
};

export function validateProfile(profile) {
  for (const key of ['companies', 'subjects']) {
    const values = profile?.[key];
    if (!Array.isArray(values) || !values.length || values.some((v) => typeof v !== 'string' || !v.trim())) {
      throw new Error(`profile.${key} 必须是非空字符串数组`);
    }
  }
  if (profile.master != null && typeof profile.master !== 'object') throw new Error('profile.master 必须是对象');
}

export function validateSheets(rows, labeled = false) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('付款单数据必须是非空 JSON 数组');
  const ids = new Set();
  for (const row of rows) {
    const sheet = labeled ? row?.sheet : row;
    if (!sheet || typeof sheet.id !== 'string' || !sheet.id.trim()) throw new Error('每张付款单必须有非空字符串 id');
    if (sheet.amount != null && !Number.isFinite(sheet.amount)) throw new Error(`金额必须是数字：${sheet.id}`);
    if (sheet.payee != null && typeof sheet.payee !== 'string') throw new Error(`收款人必须是字符串：${sheet.id}`);
    if (sheet.company != null && typeof sheet.company !== 'string') throw new Error(`付款主体必须是字符串：${sheet.id}`);
    if (ids.has(sheet.id)) throw new Error(`重复的付款单 ID：${sheet.id}`);
    ids.add(sheet.id);
    if (labeled && !decisions.includes(row.expected)) throw new Error(`非法决策标签：${sheet.id}`);
  }
  return ids;
}

// What makes two sheets "the same" for dedupe and decision backfill, mirroring
// general-agents paymentContentKey: amount + payee + pay date + contract.
export function paymentContentKey(sheet) {
  return `${sheet?.amount ?? ''}|${String(sheet?.payee ?? '').trim()}|${sheet?.date ?? ''}|${sheet?.contract ?? ''}`;
}

export function duplicateIds(sheets) {
  const firstByKey = new Map();
  const duplicates = new Set();
  for (const sheet of sheets) {
    const key = paymentContentKey(sheet);
    if (firstByKey.has(key)) {
      duplicates.add(sheet.id);
      duplicates.add(firstByKey.get(key));
    } else {
      firstByKey.set(key, sheet.id);
    }
  }
  return [...duplicates];
}

export function screen(profile, sheet, version) {
  const result = (decision, reason, evidence = []) => ({
    id: sheet.id,
    sheetName: sheet.sheetName ?? null,
    company: sheet.company?.trim() || null,
    version: version.id,
    decision,
    reason,
    evidence,
  });
  // Fixed gates, in the same order the real intake uses them.
  if (!String(sheet.payee ?? '').trim() || !Number.isFinite(sheet.amount)) {
    return result('reject', '缺少收款人或金额，不按付款单处理');
  }
  if (!sheet.company?.trim()) return result('review', '付款主体未知，请确认 1 主体甲 / 2 主体乙 / 3 主体丙');
  if (!profile.companies.includes(sheet.company.trim())) return result('reject', '该公司版式暂未接入自动出单');
  // Learned rules only narrow accept to review.
  const hit = version.rules.find((id) => RULES[id]?.test(sheet, profile));
  if (hit) return result('review', `待核实：${RULES[hit].reason}`, RULES[hit].evidence(sheet, profile));
  return result('accept', '主体已确认且必需字段齐全，可提交审批');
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
  const rows = labeled.map(({ sheet, expected }) => {
    const { decision, reason } = screen(profile, sheet, version);
    return { id: sheet.id, expected, decision, correct: decision === expected, reason };
  });
  return { version: version.id, correct: rows.filter((row) => row.correct).length, total: rows.length, rows };
}

function seenIds(state) {
  return new Set(state.history.flatMap((entry) => [...(entry.feedbackIds ?? []), ...(entry.selectionIds ?? [])]));
}

function ensureFresh(ids, used) {
  for (const id of ids) if (used.has(id)) throw new Error(`付款单 ${id} 已用于其他批次或数据划分`);
}

export function refine(profile, state, feedback, selection) {
  const feedbackIds = validateSheets(feedback, true);
  const selectionIds = validateSheets(selection, true);
  const used = seenIds(state);
  ensureFresh(feedbackIds, used);
  ensureFresh(selectionIds, new Set([...used, ...feedbackIds]));

  const parent = versionOf(state);
  // Propose using feedback only. The candidate is a bounded, review-only rule.
  const remaining = feedback.filter(({ sheet }) => screen(profile, sheet, parent).decision === 'accept');
  const candidates = Object.keys(RULES).flatMap((rule) => {
    if (parent.rules.includes(rule)) return [];
    const matching = remaining.filter(({ sheet }) => RULES[rule].test(sheet, profile));
    const positive = matching.filter(({ expected }) => expected === 'review');
    if (positive.length < 2 || matching.length !== positive.length) return [];
    return [{ rule, evidenceIds: positive.map(({ sheet }) => sheet.id) }];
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
    Object.assign(entry, {
      proposal, before: before.correct, after: after.correct, total: before.total, regressions,
      status: accepted ? 'accepted' : 'rejected',
    });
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
  ensureFresh(validateSheets(labeled, true), seenIds(state));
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
