// Format-adapter induction: the second RSI task in this repo.
//
// Task: a new bank/statement layout arrives as a cell matrix plus a few annotated
// rows. The inducer proposes an adapter (header row + column indices + field
// transforms) and the verifier checks the balance chain, totals and exclusions
// before it can be promoted. An adapter only decides HOW TO PARSE. It never
// changes an amount, payee, subject or approval decision.

const DECISION_FIELDS = ['date', 'amount', 'payee', 'summary', 'balance'];
// Real CCB/CMB exports keep debit and credit in separate columns. `credit` is
// optional: ICBC-style exports already store payments as negative amounts.
const OPTIONAL_FIELDS = ['credit'];
const ANSWER_FIELDS = DECISION_FIELDS.filter((field) => field !== 'balance');

export const TRANSFORMS = {
  date: {
    plain: (value) => normalizeDate(value),
    compact: (value) => {
      const text = String(value ?? '').trim();
      const match = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
      return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
    },
    // 银行 A 把日期和时间放在同一格，如 20261106 13:05:01.
    compact_time: (value) => {
      const text = String(value ?? '').trim();
      const match = /^(\d{4})(\d{2})(\d{2})\s/.exec(text);
      return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
    },
  },
  amount: {
    plain: (value) => toNumber(value),
    negative: (value) => {
      const number = toNumber(value);
      return number === null ? null : Math.abs(number);
    },
  },
  payee: { plain: (value) => String(value ?? '').trim() || null },
  summary: { plain: (value) => String(value ?? '').trim() || null },
  balance: { plain: (value) => toNumber(value) },
  credit: { plain: (value) => toNumber(value) ?? 0 },
};

const TRANSFORM_ORDER = { plain: 0, compact: 1, compact_time: 1, negative: 1 };

function normalizeDate(value) {
  const text = String(value ?? '').trim();
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  return match ? `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}` : null;
}

function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value === null || value === undefined || value === '') return null;
  const number = Number(String(value).replace(/[¥￥,\s]/g, ''));
  return Number.isFinite(number) ? number : null;
}

function classify(summary) {
  const text = String(summary ?? '');
  if (/手续费|服务费|汇划收入|中间业务收入|代发付费|银行收费|网银服务|证书服务|收费/.test(text)) return 'fee';
  if (/缴税|税款|税单号|TIPS|税票|税费/.test(text)) return 'tax';
  return null;
}

export function validateCase(sheetCase, labeled = true) {
  if (!sheetCase || typeof sheetCase.id !== 'string' || typeof sheetCase.family !== 'string') {
    throw new Error('格式用例必须有非空字符串 id 和 family');
  }
  if (!Array.isArray(sheetCase.sheet?.cells) || !sheetCase.sheet.cells.length) {
    throw new Error(`格式用例缺少单元格矩阵：${sheetCase.id}`);
  }
  if (!Number.isFinite(sheetCase.openingBalance)) throw new Error(`格式用例缺少期初余额：${sheetCase.id}`);
  if (!labeled) return;
  if (!Array.isArray(sheetCase.rows) || !sheetCase.rows.length) throw new Error(`格式用例缺少标注行：${sheetCase.id}`);
  for (const row of sheetCase.rows) {
    for (const field of DECISION_FIELDS) if (row[field] === undefined) throw new Error(`标注行缺少 ${field}：${sheetCase.id}`);
    if (!['pay', 'fee', 'tax', 'receive'].includes(row.kind)) throw new Error(`非法标注类型：${sheetCase.id}`);
  }
}

export function validateAdapter(adapter) {
  if (!adapter || !Number.isInteger(adapter.headerRow) || adapter.headerRow < 0) throw new Error('adapter.headerRow 非法');
  if (!adapter.fields || DECISION_FIELDS.some((field) => !Number.isInteger(adapter.fields[field]))) {
    throw new Error(`adapter.fields 必须含 ${DECISION_FIELDS.join(', ')} 的列号`);
  }
  for (const field of [...DECISION_FIELDS, ...OPTIONAL_FIELDS.filter((item) => adapter.fields[item] !== undefined)]) {
    if (!TRANSFORMS[field][adapter.transforms?.[field] ?? 'plain']) throw new Error(`未知变换：${field}`);
  }
}

export function parseRows(sheetCase, adapter) {
  validateAdapter(adapter);
  const cells = sheetCase.sheet.cells;
  const read = (row, field) => TRANSFORMS[field][adapter.transforms?.[field] ?? 'plain'](Array.isArray(row) ? row[adapter.fields[field]] : null);
  // Title rows, header names and preambles can vary between exports of the same
  // family. The first row whose mapped columns all transform is the first data
  // row, so the stored headerRow is provenance rather than an anchor.
  const start = cells.findIndex((row) => DECISION_FIELDS.every((field) => read(row, field) !== null));
  if (start === -1) return [];
  const fields = adapter.fields.credit === undefined ? DECISION_FIELDS : [...DECISION_FIELDS, 'credit'];
  return cells.slice(start)
    .filter((row) => Array.isArray(row) && row.some((cell) => cell !== '' && cell !== null && cell !== undefined))
    .map((row) => Object.fromEntries(fields.map((field) => [field, read(row, field)])));
}

// The verifier reads only the case's expected pay records and totals. It never
// reads the inducer's annotations, so an adapter cannot pass by echoing labels.
export function gradeFormat(sheetCase, adapter) {
  if (!adapter) return { status: 'no_adapter' };
  let rows;
  try {
    rows = parseRows(sheetCase, adapter);
  } catch (error) {
    return { status: 'invalid_adapter', detail: error.message };
  }
  if (!rows.length) return { status: 'no_records' };
  if (rows.some((row) => DECISION_FIELDS.some((field) => row[field] === null))) {
    return { status: 'unparsed_cell' };
  }

  let previous = sheetCase.openingBalance;
  const parsed = rows.map((row) => {
    const delta = Number((previous - row.balance).toFixed(2));
    previous = row.balance;
    return { ...row, delta };
  });
  if (parsed.some((row) => Math.abs(Math.abs(row.delta) - Math.abs(row.amount - (row.credit ?? 0))) > 0.005)) {
    return { status: 'balance_chain_failed' };
  }

  const pays = parsed.filter((row) => row.delta > 0 && !classify(row.summary));
  const fees = parsed.filter((row) => classify(row.summary) === 'fee');
  const taxes = parsed.filter((row) => classify(row.summary) === 'tax');
  const receives = parsed.filter((row) => row.delta < 0);
  const expected = sheetCase.expectedPay;
  if (!Array.isArray(expected)) return { status: 'missing_answer' };
  const fieldMismatch = pays.findIndex((row, i) => !expected[i] ||
    ANSWER_FIELDS.some((field) => row[field] !== expected[i][field]));
  if (fieldMismatch !== -1) return { status: 'field_mismatch', index: fieldMismatch };
  if (pays.length !== expected.length) return { status: pays.length > expected.length ? 'extra_payment' : 'missing_payment' };

  const totals = {
    pay: Number(pays.reduce((sum, row) => sum + row.amount, 0).toFixed(2)),
    fee: Number(fees.reduce((sum, row) => sum + row.amount, 0).toFixed(2)),
    tax: Number(taxes.reduce((sum, row) => sum + row.amount, 0).toFixed(2)),
    receive: Number(receives.reduce((sum, row) => sum + Math.abs(row.delta), 0).toFixed(2)),
    closing: parsed.at(-1).balance,
  };
  if (sheetCase.summary && Object.keys(sheetCase.summary).some((key) => sheetCase.summary[key] !== totals[key])) {
    return { status: 'total_mismatch', totals };
  }
  return { status: 'pass', totals, parsed };
}

// Induction uses annotated rows to find columns. Each cell is matched against
// every transform; a column is only chosen when all rows agree. The result is a
// candidate adapter, not a promoted policy.
export function induceAdapters(sheetCase) {
  validateCase(sheetCase);
  const cells = sheetCase.sheet.cells;
  const annotations = sheetCase.rows;
  const out = [];
  for (let headerRow = 0; headerRow < cells.length - annotations.length + 1; headerRow += 1) {
    const dataRows = cells.slice(headerRow + 1).filter((row) => Array.isArray(row) && row.some((cell) => cell !== '' && cell != null));
    if (dataRows.length !== annotations.length) continue;
    const fields = {};
    const transforms = {};
    let ok = true;
    for (const field of DECISION_FIELDS) {
      let match = null;
      const columns = Math.max(...dataRows.map((row) => row.length));
      for (let col = 0; col < columns && !match; col += 1) {
        for (const [name, apply] of Object.entries(TRANSFORMS[field])) {
          if (annotations.every((row, i) => apply(dataRows[i][col]) === row[field])) {
            match = { col, name };
            break;
          }
        }
      }
      if (!match) { ok = false; break; }
      fields[field] = match.col;
      transforms[field] = match.name;
    }
    if (annotations.every((row) => row.credit !== undefined)) {
      let credit = null;
      const columns = Math.max(...dataRows.map((row) => row.length));
      for (let col = 0; col < columns && credit === null; col += 1) {
        if (annotations.every((row, i) => TRANSFORMS.credit.plain(dataRows[i][col]) === row.credit)) credit = col;
      }
      if (credit === null) ok = false;
      else { fields.credit = credit; transforms.credit = 'plain'; }
    }
    if (ok) out.push({ headerRow, fields, transforms });
  }
  return out.sort((a, b) => a.headerRow - b.headerRow ||
    DECISION_FIELDS.reduce((score, field) => score + TRANSFORM_ORDER[a.transforms[field]] - TRANSFORM_ORDER[b.transforms[field]], 0));
}

export function initialAdapterState() {
  return { active: 'A0', versions: [{ id: 'A0', parent: null, adapters: {} }], history: [] };
}

export function adapterVersionOf(state, id = state.active) {
  const version = state.versions.find((item) => item.id === id);
  if (!version) throw new Error(`未知适配器版本：${id}`);
  return version;
}

function seenCaseIds(state) {
  return new Set(state.history.flatMap((entry) => [...(entry.teachIds ?? []), ...(entry.selectionIds ?? [])]));
}

function ensureFreshCases(cases, used) {
  for (const sheetCase of cases) {
    validateCase(sheetCase);
    if (used.has(sheetCase.id)) throw new Error(`格式用例 ${sheetCase.id} 已用于其他批次或数据划分`);
  }
}

export function evaluateCases(cases, adapters) {
  const rows = cases.map((sheetCase) => {
    const adapter = adapters?.[sheetCase.family] ?? null;
    const { status, totals } = gradeFormat(sheetCase, adapter);
    return { id: sheetCase.id, family: sheetCase.family, status, correct: status === 'pass', totals };
  });
  return { correct: rows.filter((row) => row.correct).length, total: rows.length, rows };
}

export function adapterRefine(state, teach, selection) {
  ensureFreshCases(teach, seenCaseIds(state));
  ensureFreshCases(selection, new Set([...seenCaseIds(state), ...teach.map((sheetCase) => sheetCase.id)]));
  const parent = adapterVersionOf(state);
  const proposal = {};
  for (const sheetCase of teach) {
    const candidate = induceAdapters(sheetCase).find((adapter) => gradeFormat(sheetCase, adapter).status === 'pass');
    if (candidate) proposal[sheetCase.family] = candidate;
  }
  const entry = {
    type: 'adapter_refine', parent: parent.id,
    teachIds: teach.map((sheetCase) => sheetCase.id),
    selectionIds: selection.map((sheetCase) => sheetCase.id),
  };
  if (!Object.keys(proposal).length) {
    Object.assign(entry, { status: 'no_candidate', reason: '标注不足以归纳出通过校验的列映射' });
  } else {
    const candidate = { id: `A${state.versions.length}`, parent: parent.id, adapters: { ...parent.adapters, ...proposal } };
    const before = evaluateCases(selection, parent.adapters);
    const after = evaluateCases(selection, candidate.adapters);
    const regressions = before.rows.filter((row, i) => row.correct && !after.rows[i].correct).map((row) => row.id);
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

export function adapterBlindEval(state, cases, versions) {
  ensureFreshCases(cases, seenCaseIds(state));
  const results = versions.map((id) => ({ version: id, ...evaluateCases(cases, adapterVersionOf(state, id).adapters) }));
  const pairs = results.slice(1).map((current, i) => {
    const previous = results[i];
    const wins = current.rows.filter((row, j) => row.correct && !previous.rows[j].correct).length;
    const losses = current.rows.filter((row, j) => !row.correct && previous.rows[j].correct).length;
    return { baseline: previous.version, candidate: current.version, wins, losses, ties: current.total - wins - losses };
  });
  return { results, pairs };
}

export function adapterRollback(state, target) {
  adapterVersionOf(state, target);
  if (target !== state.active) {
    state.history.push({ type: 'adapter_rollback', from: state.active, to: target });
    state.active = target;
  }
  return state.active;
}

export function oneShotAdapters(teach) {
  const candidate = {};
  for (const sheetCase of teach) {
    const adapter = induceAdapters(sheetCase).find((item) => gradeFormat(sheetCase, item).status === 'pass');
    if (adapter) candidate[sheetCase.family] = adapter;
  }
  return candidate;
}
