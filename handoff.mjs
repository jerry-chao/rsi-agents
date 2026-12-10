// Offline demo of the Payment Agent → RSI Agent handoff boundary.
// This module never reads a workbook, contacts WeCom, edits general-agents or
// deploys anything. The model adapter receives only already-redacted facts.

import { randomUUID } from 'node:crypto';

export const SCHEMA_VERSION = '1.0';
export const TRIAGE_THRESHOLD = 0.7;

export const HANDOFF_TRIGGERS = [
  'need_company_unresolved',
  'unsupported_company',
  'parse_error_allowlisted',
  'not_payment_after_clarification',
  'decision_backfill_mismatch',
  'format_schema_unknown',
];

export const REASON_CODES = [
  'clarification_unresolved',
  'unsupported_layout',
  'allowlisted_parse_error',
  'not_payment_conflict',
  'decision_mismatch',
  'unknown_schema',
];

const REASON_BY_TRIGGER = {
  need_company_unresolved: 'clarification_unresolved',
  unsupported_company: 'unsupported_layout',
  parse_error_allowlisted: 'allowlisted_parse_error',
  not_payment_after_clarification: 'not_payment_conflict',
  decision_backfill_mismatch: 'decision_mismatch',
  format_schema_unknown: 'unknown_schema',
};

const ALLOWED_FACT_KEYS = [
  'id', 'trigger', 'payment_agent_version', 'evaluator_version', 'shape', 'counts',
  'clarification', 'error_code', 'triageSignal', 'created_at',
];
const PACKAGE_KEYS = [
  'schema_version', 'handoff_id', 'trigger', 'payment_agent_version', 'evaluator_version',
  'shape', 'counts', 'clarification', 'error_code', 'triage', 'created_at',
];
const SHAPE_KEYS = ['sheet_count', 'header_row', 'detected_fields', 'date_format', 'debit_credit_split'];
const COUNT_KEYS = ['payments', 'incomes', 'fees', 'taxes'];
const CLARIFICATION_KEYS = ['question_codes', 'answer_codes', 'unresolved'];
const TRIAGE_KEYS = ['engine', 'reason_code', 'confidence'];
const FORBIDDEN_MARKERS = ['DECOY_', '/tmp/', 'userid', 'chatid', 'botid', 'raw_reason', 'sheet_name'];
const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const sameKeys = (value, keys) => isObject(value) &&
  Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));

// Payment Agent calls this before a fact can leave its process. Unknown keys
// are dropped, not forwarded; the caller never decides what counts as sensitive.
export function redactFacts(raw) {
  const dropped = Object.keys(raw ?? {}).filter((key) => !ALLOWED_FACT_KEYS.includes(key));
  const facts = Object.fromEntries(ALLOWED_FACT_KEYS.filter((key) => raw?.[key] !== undefined).map((key) => [key, raw[key]]));
  if (!HANDOFF_TRIGGERS.includes(facts.trigger)) throw new Error(`非法 HandoffTrigger：${facts.trigger}`);
  if (!isObject(facts.shape) || !isObject(facts.counts) || !isObject(facts.clarification)) {
    throw new Error('HandoffPackage 需要 shape / counts / clarification 结构字段');
  }
  if (!sameKeys(facts.shape, SHAPE_KEYS) || !sameKeys(facts.counts, COUNT_KEYS) || !sameKeys(facts.clarification, CLARIFICATION_KEYS)) {
    throw new Error('HandoffPackage 的结构字段不符合封闭 schema');
  }
  return { facts, dropped };
}

export function mockTriage(facts) {
  return {
    trigger: facts.trigger,
    escalate: true,
    reason_code: facts.triageSignal?.reason_code ?? REASON_BY_TRIGGER[facts.trigger],
    confidence: facts.triageSignal?.confidence ?? 0.9,
  };
}

// Optional real model: only the already-redacted facts are serialized. Keys are
// read from the environment and never logged or stored in the package.
export async function runTriage(facts, { mode = process.env.RSI_TRIAGE_MODE ?? 'mock' } = {}) {
  if (mode === 'mock') return mockTriage(facts);
  if (mode !== 'http') throw new Error(`未知 triage 模式：${mode}`);
  const url = process.env.RSI_TRIAGE_URL;
  if (!url) throw new Error('RSI_TRIAGE_MODE=http 需要设置 RSI_TRIAGE_URL');
  const headers = { 'content-type': 'application/json' };
  if (process.env.RSI_TRIAGE_KEY) headers.authorization = `Bearer ${process.env.RSI_TRIAGE_KEY}`;
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ schema_version: SCHEMA_VERSION, facts }),
  });
  if (!response.ok) throw new Error(`triage endpoint ${response.status}`);
  const result = await response.json();
  if (!isObject(result) || !HANDOFF_TRIGGERS.includes(result.trigger) || typeof result.escalate !== 'boolean' ||
      !REASON_CODES.includes(result.reason_code) || !Number.isFinite(result.confidence)) {
    throw new Error('triage endpoint 返回非法结构');
  }
  return { trigger: result.trigger, escalate: result.escalate, reason_code: result.reason_code, confidence: result.confidence };
}

export function decideHandoff(facts, triage) {
  const reasons = [];
  if (!HANDOFF_TRIGGERS.includes(triage.trigger)) reasons.push('trigger_not_allowlisted');
  if (triage.trigger !== facts.trigger) reasons.push('trigger_mismatch');
  if (!REASON_CODES.includes(triage.reason_code)) reasons.push('reason_code_not_allowlisted');
  if (triage.escalate !== true) reasons.push('not_escalated');
  if (!Number.isFinite(triage.confidence) || triage.confidence < TRIAGE_THRESHOLD) reasons.push('confidence_below_threshold');
  return { decision: reasons.length ? 'no_handoff' : 'handoff', reasons };
}

export function buildHandoffPackage(facts, triage, { engine = 'mock', handoffId = randomUUID(), createdAt } = {}) {
  return {
    schema_version: SCHEMA_VERSION,
    handoff_id: handoffId,
    trigger: facts.trigger,
    payment_agent_version: String(facts.payment_agent_version ?? 'unknown'),
    evaluator_version: String(facts.evaluator_version ?? 'unknown'),
    shape: facts.shape,
    counts: facts.counts,
    clarification: facts.clarification,
    error_code: facts.error_code ?? null,
    triage: { engine, reason_code: triage.reason_code, confidence: triage.confidence },
    created_at: createdAt ?? new Date().toISOString(),
  };
}

export function validateHandoffPackage(pkg, { decoys = [] } = {}) {
  const problems = [];
  if (!sameKeys(pkg, PACKAGE_KEYS)) problems.push('顶层字段不符合封闭 schema');
  if (pkg?.schema_version !== SCHEMA_VERSION) problems.push('schema_version 不匹配');
  if (typeof pkg?.handoff_id !== 'string' || !pkg.handoff_id.trim()) problems.push('handoff_id 非法');
  if (!HANDOFF_TRIGGERS.includes(pkg?.trigger)) problems.push('trigger 不在白名单');
  if (!sameKeys(pkg?.shape, SHAPE_KEYS)) problems.push('shape 字段不合法');
  else {
    if (!Number.isInteger(pkg.shape.sheet_count) || pkg.shape.sheet_count < 0) problems.push('sheet_count 非法');
    if (pkg.shape.header_row !== null && !Number.isInteger(pkg.shape.header_row)) problems.push('header_row 非法');
    if (!Array.isArray(pkg.shape.detected_fields) || !pkg.shape.detected_fields.every((item) => typeof item === 'string')) problems.push('detected_fields 非法');
    if (!['iso', 'compact', 'compact_time', 'unknown'].includes(pkg.shape.date_format)) problems.push('date_format 非法');
    if (typeof pkg.shape.debit_credit_split !== 'boolean') problems.push('debit_credit_split 非法');
  }
  if (!sameKeys(pkg?.counts, COUNT_KEYS) || !COUNT_KEYS.every((key) => Number.isInteger(pkg.counts[key]) && pkg.counts[key] >= 0)) {
    problems.push('counts 字段不合法');
  }
  if (!sameKeys(pkg?.clarification, CLARIFICATION_KEYS) ||
      !['question_codes', 'answer_codes'].every((key) => Array.isArray(pkg.clarification[key])) ||
      typeof pkg.clarification.unresolved !== 'boolean') problems.push('clarification 字段不合法');
  if (pkg?.error_code !== null && typeof pkg.error_code !== 'string') problems.push('error_code 非法');
  if (!sameKeys(pkg?.triage, TRIAGE_KEYS) || !REASON_CODES.includes(pkg.triage.reason_code) ||
      !Number.isFinite(pkg.triage.confidence)) problems.push('triage 字段不合法');
  if (typeof pkg?.created_at !== 'string' || Number.isNaN(Date.parse(pkg.created_at))) problems.push('created_at 非法');

  // A UUID's final segment is 12 hex chars and can be all digits; it is an
  // identifier, not a bank account. Mask it before the long-number gate.
  const serialized = JSON.stringify(pkg ?? {}).replace(UUID_RE, '<uuid>');
  for (const marker of [...FORBIDDEN_MARKERS, ...decoys]) {
    if (marker && serialized.includes(marker)) problems.push(`包含禁止内容：${marker.slice(0, 24)}`);
  }
  if (/\b\d{12,}\b/.test(serialized)) problems.push('包含连续长数字');
  return { ok: problems.length === 0, problems };
}

const IMPROVEMENTS = {
  need_company_unresolved: ['L1', 'company_alias_rule'],
  unsupported_company: ['L0', 'layout_adapter'],
  parse_error_allowlisted: ['L0', 'field_alias'],
  not_payment_after_clarification: ['L1', 'review_rule'],
  decision_backfill_mismatch: ['L1', 'content_key_rule'],
  format_schema_unknown: ['L0', 'format_adapter'],
};

export function proposeImprovement(pkg) {
  const [surface, change_kind] = IMPROVEMENTS[pkg.trigger];
  return {
    schema_version: SCHEMA_VERSION,
    based_on: pkg.handoff_id,
    surface,
    change_kind,
    written_to: null,
    requires_human_review: true,
  };
}

export function evaluateCandidate(pkg, candidate) {
  return {
    schema_version: SCHEMA_VERSION,
    status: 'demo_only',
    based_on: pkg.handoff_id,
    surface: candidate.surface,
    before: pkg.counts.payments,
    after: pkg.counts.payments,
    regressions: [],
    rollback: { available: true, action: 'discard_candidate' },
    note: 'candidate 未写入 general-agents，未部署',
  };
}

export async function runHandoffDemo(cases, { mode = 'mock' } = {}) {
  const results = [];
  for (const item of cases) {
    const { facts, dropped } = redactFacts(item.raw ?? item);
    const triage = await runTriage(facts, { mode });
    const decision = decideHandoff(facts, triage);
    const pkg = decision.decision === 'handoff'
      ? buildHandoffPackage(facts, triage, { engine: mode })
      : null;
    const validation = pkg ? validateHandoffPackage(pkg, { decoys: item.decoys }) : null;
    const candidate = validation?.ok ? proposeImprovement(pkg) : null;
    const evaluation = candidate ? evaluateCandidate(pkg, candidate) : null;
    results.push({
      id: facts.id, trigger: facts.trigger, dropped, triage, decision,
      package: pkg, validation, candidate, evaluation,
    });
  }
  return { schema_version: SCHEMA_VERSION, threshold: TRIAGE_THRESHOLD, results };
}
