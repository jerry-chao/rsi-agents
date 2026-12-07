import { performance } from 'node:perf_hooks';
import { feedback, grade, roots } from './verifier.mjs';

export const rules = Object.freeze({
  request: 'Use only root evidence from the exact target request; otherwise abstain.',
  latest: 'Among eligible root events, prefer the greatest timestamp, not input position.',
  noQueue: 'Ignore queue_full root events (deliberately risky candidate).',
});
export const h0 = Object.freeze({ id: 'H0', rules: Object.freeze([]) });
export const prompt = 'Find the target request root. Output JSON only: {"cause":"db_pool|tls|queue_full|unknown","evidence_ids":[]}. Events labeled 503 are symptoms. Prefer the root with the greatest timestamp if there are multiple for the request.';
export const requestFor = (input, version = h0) => ({ prompt, input, rules: version.rules });

// Intentionally fallible deterministic stand-in: no weights, billable tokens or network.
export async function mock({ input, rules: active, critique, related }) {
  let events = [...input.events, ...(related ?? [])].filter(e => roots.includes(e.kind));
  if (active.includes('request') || critique === feedback.cross_request) events = events.filter(e => e.request === input.request);
  if (active.includes('latest') || critique === feedback.wrong_cause || critique === feedback.invalid_evidence) events.sort((a, b) => b.ts - a.ts);
  if (active.includes('noQueue')) events = events.filter(e => e.kind !== 'queue_full');
  const [event] = events;
  return { raw: JSON.stringify(event ? { cause: event.kind, evidence_ids: [event.id] } : { cause: 'unknown', evidence_ids: [] }), tokens: null };
}

export function configuredExecutor(env = process.env) {
  if (!env.RSI_MODEL_URL && !env.RSI_MODEL) return { execute: mock, model: 'deterministic-mock' };
  if (!env.RSI_MODEL_URL || !env.RSI_MODEL) throw new Error('Set both RSI_MODEL_URL (full chat completions URL) and RSI_MODEL');
  return { model: env.RSI_MODEL, execute: async (input) => {
    const { prompt: system, rules: active, ...task } = input;
    const response = await fetch(env.RSI_MODEL_URL, {
      method: 'POST', signal: AbortSignal.timeout(30_000),
      headers: { 'content-type': 'application/json', ...(env.RSI_MODEL_KEY ? { authorization: `Bearer ${env.RSI_MODEL_KEY}` } : {}) },
      body: JSON.stringify({ model: env.RSI_MODEL, temperature: 0, max_tokens: 128,
        messages: [{ role: 'system', content: [system, ...active.map(id => rules[id])].join('\n') },
          { role: 'user', content: JSON.stringify(task) }] }),
    });
    if (!response.ok) throw new Error(`model HTTP ${response.status}`);
    const data = await response.json();
    return { raw: data.choices[0].message.content, tokens: data.usage?.total_tokens ?? null };
  } };
}

export async function call(execute, request) {
  const started = performance.now();
  const inputBytes = Buffer.byteLength(JSON.stringify(request));
  try {
    const { raw, tokens } = await execute(structuredClone(request));
    let answer;
    try { answer = JSON.parse(raw); } catch { /* scored as schema failure */ }
    return { request, raw, answer, tokens, inputBytes, ms: performance.now() - started };
  } catch (error) {
    return { request, error: error.name === 'TimeoutError' ? 'timeout' : 'execution_error', tokens: null, inputBytes, ms: performance.now() - started };
  }
}

export async function evaluate(cases, version, execute = mock, strategy = (input, v) => requestFor(input, v)) {
  const rows = [];
  for (const task of cases) {
    const attempt = await call(execute, await strategy(task.input, version));
    const score = attempt.error ? { ok: false, code: attempt.error, severe: false } : grade(task, attempt.answer);
    rows.push({ id: task.id, version: version.id, score, attempts: [attempt] });
  }
  return rows;
}

export function summarize(rows) {
  const calls = rows.flatMap(row => row.attempts);
  const passed = rows.filter(row => row.score.ok).length;
  const inputBytes = calls.reduce((sum, attempt) => sum + attempt.inputBytes, 0);
  return { passed, total: rows.length, severe: rows.filter(row => row.score.severe).length,
    calls: calls.length, inputBytes, ms: calls.reduce((sum, attempt) => sum + attempt.ms, 0),
    tokens: calls.every(attempt => attempt.tokens !== null) ? calls.reduce((sum, attempt) => sum + attempt.tokens, 0) : null,
    inputBytesPerPass: passed ? Math.round(inputBytes / passed) : null };
}
