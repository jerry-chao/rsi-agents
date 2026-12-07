import { fixture } from './cases.mjs';

// Public teaching holdout; not evidence of external generalization. Never imported by the refiner.
export const holdout = [
  fixture('t1', 'overlapping-time-domains', [['r2', 'queue_full', 42], ['r1', 'tls', 3], ['r1', '503', 4]], 1),
  fixture('t2', 'peer-failure-while-target-starts', [['r2', 'db_pool', 7], ['r1', 'start', 1], ['r1', '503', 5]]),
  fixture('t3', 'reordered-retry-chain', [['r1', 'tls', 12], ['r1', 'db_pool', 41], ['r1', 'queue_full', 3]], 1),
  fixture('t4', 'cross-request-and-replay', [['r2', 'tls', 2], ['r1', 'db_pool', 12], ['r1', 'queue_full', 44]], 2),
  fixture('t5', 'service-mesh-evidence', [['r1', 'heartbeat', 1], ['r1', 'queue_full', 2], ['r2', 'tls', 3]], 1),
  fixture('t6', 'duplicate-symptoms', [['r1', '503', 2], ['r1', '503', 5]]),
  fixture('t7', 'target-root-after-status-block', [['r1', 'start', 0], ['r2', 'tls', 12], ...[2, 3, 4].map(ts => ['r1', 'heartbeat', ts]), ['r1', 'db_pool', 5]], 5),
  fixture('t8', 'stale-and-fresh-same-cause', [['r1', 'db_pool', 1], ['r1', '503', 8], ['r1', 'db_pool', 6]], 2),
  fixture('t9', 'target-after-empty-peer', [['r2', 'start', 1], ['r1', 'tls', 2]], 1),
  fixture('t10', 'root-past-retrieval-budget', [...Array.from({ length: 8 }, (_, i) => ['r1', 'heartbeat', i]), ['r1', 'db_pool', 12]], 8),
  fixture('t11', 'empty-log', []),
  fixture('t12', 'root-at-first-target-after-noise', [['r2', 'heartbeat', 1], ['r2', '503', 2], ['r1', 'db_pool', 3]], 2),
];
