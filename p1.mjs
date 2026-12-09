// P1 offline replay: compare what extract_records.py returns for desensitized
// copies of the two real inputs against the frozen record contract. This module
// is pure; running the Python extractor lives in cli.mjs.

const RECORD_FIELDS = ['date', 'direction', 'amount', 'payee', 'summary', 'subject'];

function compareList(actual, expected, fields, label, out) {
  if (!Array.isArray(actual) || actual.length !== expected.length) {
    out.push(`${label}: 期望 ${expected.length} 条，实际 ${Array.isArray(actual) ? actual.length : '非数组'}`);
    return;
  }
  expected.forEach((row, i) => {
    for (const field of fields) {
      if (actual[i]?.[field] !== row[field]) {
        out.push(`${label}[${i}].${field}: 期望 ${JSON.stringify(row[field])}，实际 ${JSON.stringify(actual[i]?.[field])}`);
      }
    }
  });
}

export function gradeExtract(result, expected) {
  const mismatches = [];
  if (!result?.ok) return { status: 'extract_failed', mismatches: ['extract_records.py 未返回 ok'] };
  compareList(result.records, expected.records, RECORD_FIELDS, 'records', mismatches);
  compareList(result.incomes, expected.incomes, ['date', 'amount', 'payee'], 'incomes', mismatches);
  compareList(result.excluded?.fees, expected.excluded.fees, ['date', 'amount', 'payee'], 'excluded.fees', mismatches);
  compareList(result.excluded?.taxes, expected.excluded.taxes, ['date', 'amount', 'payee'], 'excluded.taxes', mismatches);
  for (const [key, value] of Object.entries(expected.summary)) {
    if (result.summary?.[key] !== value) mismatches.push(`summary.${key}: 期望 ${value}，实际 ${result.summary?.[key]}`);
  }
  return { status: mismatches.length ? 'extract_mismatch' : 'pass', mismatches };
}
