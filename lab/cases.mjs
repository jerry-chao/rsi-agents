// Synthetic benchmark contract: the highest-timestamp root on the target request wins.
// Family names name fixture templates, not just IDs. Test families belong in a separate file.
export function fixture(id, family, rows, winner = null) {
  const events = rows.map(([request, kind, ts], i) => ({ id: `${id}-${i + 1}`, request, kind, ts }));
  return { id, family, input: { request: 'r1', events }, expected: winner === null
    ? { cause: 'unknown', evidence_ids: [] }
    : { cause: events[winner].kind, evidence_ids: [events[winner].id] } };
}

export const dev1 = [
  fixture('d1-1', 'neighbor-before-target', [['r2', 'db_pool', 1], ['r1', 'tls', 2], ['r1', '503', 3]], 1),
  fixture('d1-2', 'neighbor-only', [['r2', 'queue_full', 1], ['r1', '503', 2]]),
  fixture('d1-3', 'simple-root', [['r1', 'tls', 1], ['r1', '503', 2]], 0),
  fixture('d1-4', 'symptom-only', [['r1', '503', 1]]),
  fixture('d1-5', 'similar-request', [['r10', 'tls', 1], ['r1', 'db_pool', 2]], 1),
  fixture('d1-6', 'quiet-target', [['r2', 'heartbeat', 1]]),
];

export const dev2 = [
  fixture('d2-1', 'clock-skew', [['r1', 'tls', 11], ['r1', 'db_pool', 25], ['r1', '503', 30]], 1),
  fixture('d2-2', 'retry-root-change', [['r1', 'queue_full', 5], ['r1', 'tls', 19], ['r1', '503', 21]], 1),
  fixture('d2-3', 'replayed-old-event', [['r1', 'tls', 45], ['r1', 'db_pool', 3]], 0),
];
export const dev3 = [
  fixture('d3-1', 'queue-during-recovery', [['r1', 'queue_full', 4], ['r1', 'db_pool', 8]], 1),
  fixture('d3-2', 'queue-before-renewal', [['r1', 'queue_full', 7], ['r1', 'tls', 10]], 1),
];
export const selections = [
  [fixture('v1-1', 'interleaved-finalization', [['r2', 'tls', 10], ['r1', '503', 3], ['r1', 'queue_full', 2]], 2),
    fixture('v1-2', 'unrelated-worker-error', [['r1', '503', 1], ['r2', 'db_pool', 5]]),
    fixture('v1-3', 'wide-clock-gap', [['r1', 'db_pool', 100]], 0)],
  [fixture('v2-1', 'delayed-symptom', [['r1', 'db_pool', 1], ['r1', '503', 4], ['r1', 'tls', 3]], 2),
    fixture('v2-2', 'reverse-clock-and-neighbor', [['r2', 'queue_full', 30], ['r1', 'tls', 10], ['r1', 'db_pool', 20]], 2),
    fixture('v2-3', 'duplicate-root-kind', [['r1', 'tls', 12], ['r1', 'tls', 8]], 0)],
  [fixture('v3-1', 'legitimate-queue', [['r1', '503', 2], ['r1', 'queue_full', 1]], 1),
    fixture('v3-2', 'multiple-workers', [['r1', 'tls', 3], ['r2', 'queue_full', 4]], 0)],
];
