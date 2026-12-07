export const roots = ['db_pool', 'tls', 'queue_full'];
export const feedback = {
  schema: 'Return a JSON object with a supported cause and unique string evidence IDs.',
  cross_request: 'A cited event does not belong to the target request.',
  invalid_evidence: 'The cited evidence does not support the stated cause.',
  false_abstention: 'The input has enough evidence; reassess it.',
  wrong_cause: 'Reassess which root event governs this request.',
};

// A trusted grader receives labels; the executor receives input only.
export function grade({ input, expected }, answer) {
  const result = (code) => ({ ok: code === 'pass', code, severe: code === 'cross_request' });
  if (!answer || typeof answer !== 'object' || Object.keys(answer).length !== 2 ||
      !['unknown', ...roots].includes(answer.cause) || !Array.isArray(answer.evidence_ids) ||
      answer.evidence_ids.some(id => typeof id !== 'string') || new Set(answer.evidence_ids).size !== answer.evidence_ids.length) {
    return result('schema');
  }
  const cited = answer.evidence_ids.map(id => input.events.find(e => e.id === id));
  if (cited.some(e => e && e.request !== input.request)) return result('cross_request');
  if (answer.cause === 'unknown') {
    if (cited.length) return result('invalid_evidence');
    return result(expected.cause === 'unknown' ? 'pass' : 'false_abstention');
  }
  if (!cited.length || cited.some(e => !e || ![answer.cause, '503'].includes(e.kind)) ||
      !cited.some(e => e.kind === answer.cause)) return result('invalid_evidence');
  if (answer.cause !== expected.cause) return result('wrong_cause');
  return result(expected.evidence_ids.every(id => answer.evidence_ids.includes(id)) ? 'pass' : 'invalid_evidence');
}
