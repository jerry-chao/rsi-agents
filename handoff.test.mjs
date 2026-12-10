import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  HANDOFF_TRIGGERS, TRIAGE_THRESHOLD, buildHandoffPackage, decideHandoff, mockTriage,
  redactFacts, runHandoffDemo, validateHandoffPackage,
} from './handoff.mjs';
import { handoffCases, lowConfidenceCase } from './handoff-fixtures.mjs';

test('trigger whitelist has exactly the six agreed values', () => {
  assert.deepEqual(HANDOFF_TRIGGERS, [
    'need_company_unresolved', 'unsupported_company', 'parse_error_allowlisted',
    'not_payment_after_clarification', 'decision_backfill_mismatch', 'format_schema_unknown',
  ]);
  assert.equal(TRIAGE_THRESHOLD, 0.7);
  assert.deepEqual(handoffCases.map(({ trigger }) => trigger), HANDOFF_TRIGGERS);
});

test('redaction drops sensitive decoys before package construction', () => {
  const { facts, dropped } = redactFacts(handoffCases[0].raw);
  assert.ok(dropped.includes('sensitive'));
  assert.equal(Object.hasOwn(facts, 'sensitive'), false);
  const pkg = buildHandoffPackage(facts, mockTriage(facts), { handoffId: 'fixed-id', createdAt: '2026-12-09T00:00:00.000Z' });
  const validation = validateHandoffPackage(pkg, { decoys: handoffCases[0].decoys });
  assert.equal(validation.ok, true, validation.problems.join('; '));
  for (const decoy of handoffCases[0].decoys) assert.equal(JSON.stringify(pkg).includes(decoy), false);
});

test('handoff requires allowlisted trigger, escalation and confidence threshold', () => {
  const { facts } = redactFacts(handoffCases[0].raw);
  assert.equal(decideHandoff(facts, mockTriage(facts)).decision, 'handoff');
  assert.deepEqual(decideHandoff(facts, { ...mockTriage(facts), confidence: 0.69 }).reasons, ['confidence_below_threshold']);
  assert.deepEqual(decideHandoff(facts, { ...mockTriage(facts), escalate: false }).reasons, ['not_escalated']);
  assert.deepEqual(decideHandoff(facts, { ...mockTriage(facts), trigger: 'free_text' }).reasons, ['trigger_not_allowlisted', 'trigger_mismatch']);
  assert.deepEqual(decideHandoff(facts, { ...mockTriage(facts), reason_code: 'opaque' }).reasons, ['reason_code_not_allowlisted']);
});

test('low-confidence triage fails closed without a package', async () => {
  const report = await runHandoffDemo([lowConfidenceCase]);
  assert.equal(report.results[0].decision.decision, 'no_handoff');
  assert.equal(report.results[0].package, null);
  assert.equal(report.results[0].candidate, null);
});

test('demo chain covers six triggers with valid packages, candidates and rollback reports', async () => {
  const report = await runHandoffDemo(handoffCases);
  assert.equal(report.results.length, 6);
  for (const item of report.results) {
    assert.equal(item.decision.decision, 'handoff', item.id);
    assert.equal(item.validation.ok, true, `${item.id}: ${item.validation.problems.join('; ')}`);
    assert.equal(item.candidate.requires_human_review, true);
    assert.equal(item.candidate.written_to, null);
    assert.equal(item.evaluation.status, 'demo_only');
    assert.equal(item.evaluation.rollback.available, true);
    assert.equal(item.evaluation.note.includes('general-agents'), true);
  }
});

test('an all-digit UUID tail is an identifier, not a long numeric secret', () => {
  const { facts } = redactFacts(handoffCases[0].raw);
  const handoffId = '00000000-0000-0000-0000-' + '123456789' + '012';
  const pkg = buildHandoffPackage(facts, mockTriage(facts), { handoffId });
  assert.equal(validateHandoffPackage(pkg, { decoys: handoffCases[0].decoys }).ok, true);
});

test('package schema is closed and rejects injected sensitive data', async () => {
  const report = await runHandoffDemo([handoffCases[0]]);
  const pkg = report.results[0].package;
  assert.equal(validateHandoffPackage({ ...pkg, extra: 1 }).ok, false);
  const injected = { ...pkg, error_code: 'NO_ALIAS DECOY_USERID' };
  assert.equal(validateHandoffPackage(injected, { decoys: handoffCases[0].decoys }).ok, false);
  const longNumber = { ...pkg, error_code: '1234567890' + '123' };
  assert.equal(validateHandoffPackage(longNumber).ok, false);
});
