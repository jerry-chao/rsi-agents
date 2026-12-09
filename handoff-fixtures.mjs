// Synthetic handoff cases. Every `sensitive` block is a decoy: it must be
// dropped by redactFacts before a HandoffPackage can be built.

const versions = { payment_agent_version: 'payment@demo', evaluator_version: 'rsi-agents@demo' };

const makeCase = (id, trigger, overrides = {}) => {
  const raw = {
    id,
    trigger,
    ...versions,
    shape: {
      sheet_count: 2,
      header_row: 1,
      detected_fields: ['date', 'amount', 'payee', 'balance'],
      date_format: 'compact_time',
      debit_credit_split: true,
      ...overrides.shape,
    },
    counts: { payments: 12, incomes: 3, fees: 2, taxes: 0, ...overrides.counts },
    clarification: {
      question_codes: ['company'],
      answer_codes: ['unrecognized'],
      unresolved: true,
      ...overrides.clarification,
    },
    error_code: overrides.error_code ?? 'NO_ALIAS',
    triageSignal: { confidence: overrides.confidence ?? 0.92, reason_code: overrides.reason_code },
    sensitive: {
      raw_reason: 'DECOY_REASON_WITH_PAYEE_AND_ACCOUNT',
      sheet_name: 'DECOY_SHEET_NAME',
      userid: 'DECOY_USERID',
      chatid: 'DECOY_CHATID',
      botid: 'DECOY_BOTID',
      account: '0000 0000 0000 0000',
      file_path: 'DECOY_LOCAL_PATH',
    },
  };
  if (overrides.reason_code === undefined) delete raw.triageSignal.reason_code;
  return {
    id,
    trigger,
    raw,
    decoys: [
      'DECOY_REASON_WITH_PAYEE_AND_ACCOUNT', 'DECOY_SHEET_NAME', 'DECOY_USERID',
      'DECOY_CHATID', 'DECOY_BOTID', 'DECOY_LOCAL_PATH',
    ],
    expectedDecision: overrides.expectedDecision ?? 'handoff',
  };
};

export const handoffCases = [
  makeCase('h1', 'need_company_unresolved'),
  makeCase('h2', 'unsupported_company', {
    clarification: { question_codes: ['company'], answer_codes: ['jinhua'], unresolved: true },
    error_code: 'LAYOUT_UNSUPPORTED',
  }),
  makeCase('h3', 'parse_error_allowlisted', {
    shape: { header_row: null, detected_fields: [], date_format: 'unknown', debit_credit_split: false },
    error_code: 'DUMP_TIMEOUT',
  }),
  makeCase('h4', 'not_payment_after_clarification', {
    clarification: { question_codes: ['is_payment'], answer_codes: ['confirmed'], unresolved: true },
    error_code: 'NOT_RECOGNIZED',
  }),
  makeCase('h5', 'decision_backfill_mismatch', {
    counts: { payments: 8, incomes: 1, fees: 1, taxes: 0 },
    error_code: 'NO_MATCHING_PAYMENT',
  }),
  makeCase('h6', 'format_schema_unknown', {
    shape: { sheet_count: 1, header_row: null, detected_fields: ['amount'], date_format: 'unknown', debit_credit_split: false },
    error_code: 'SCHEMA_UNKNOWN',
  }),
];

// A separate fail-closed case used by tests; it is not part of the six-trigger
// happy-path fixture set.
export const lowConfidenceCase = makeCase('h-low', 'need_company_unresolved', {
  confidence: 0.4,
  expectedDecision: 'no_handoff',
});
