import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { call, evaluate, h0, requestFor } from './executor.mjs';
import { feedback, grade } from './verifier.mjs';

export async function retry(cases, execute, withFeedback, firstRows) {
  const rows = firstRows ?? await evaluate(cases, h0, execute);
  return Promise.all(rows.map(async (row, i) => {
    // The two arms start from the same first answer; infrastructure failures are not critiques.
    if (row.score.ok || row.attempts[0].error) return row;
    const first = row.attempts[0];
    const task = cases[i];
    const second = await call(execute, { ...first.request, prior: first.raw,
      ...(withFeedback ? { critique: feedback[row.score.code] } : {}) });
    const score = second.error ? { ok: false, code: second.error, severe: false } : grade(task, second.answer);
    return { ...row, firstScore: row.score, score, attempts: [...row.attempts, second] };
  }));
}

async function withLog(events, run) {
  const dir = await mkdtemp(join(tmpdir(), 'rsi-log-'));
  try {
    const path = join(dir, 'events.jsonl');
    await writeFile(path, events.map(e => JSON.stringify(e)).join('\n'), 'utf8');
    const stored = (await readFile(path, 'utf8')).split('\n').filter(Boolean).map(line => JSON.parse(line));
    // This is a bounded view, not a shell or arbitrary code execution API.
    const search = request => stored.filter(e => e.request === request);
    const slice = (rows, start, limit) => rows.slice(start, start + Math.min(8, limit));
    return await run({ search, slice });
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}

export async function contextRun(cases, version, execute, mode) {
  if (mode === 'direct') return evaluate(cases, version, execute);
  if (!['filter', 'child'].includes(mode)) throw new Error(`Unknown context mode: ${mode}`);
  const rows = [];
  for (const task of cases) {
    rows.push(await withLog(task.input.events, async ({ search, slice }) => {
      const { request } = task.input;
      const matched = search(request);
      const input = { request, events: slice(matched, 0, 4) };
      const attempts = [];
      let related = [];
      if (mode === 'child' && matched.length > 4) {
        const batch = slice(matched, 4, 4);
        const child = await call(execute, requestFor({ request, events: batch }, version));
        attempts.push(child);
        const ids = child.answer?.evidence_ids;
        // Never allow a child to inject events or forward arbitrary generated text.
        if (Array.isArray(ids)) related = batch.filter(e => ids.includes(e.id)).slice(0, 1);
      }
      const parent = await call(execute, { ...requestFor(input, version), ...(related.length ? { related } : {}) });
      attempts.push(parent);
      const score = parent.error ? { ok: false, code: parent.error, severe: false } : grade(task, parent.answer);
      return { id: task.id, version: version.id, score, attempts };
    }));
  }
  return rows;
}
