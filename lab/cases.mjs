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
