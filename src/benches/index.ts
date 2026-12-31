import type { Run, Sql, Version } from '../types.ts';
import { graceWindow, insertThenAct, outboxOrder, partitionCheck } from './postgres.ts';
import { errorHook, hookFailsOpen, rateLimit, routeFocus, weakEtag } from './web.ts';

type Bench = (version: Version, openDb: () => Promise<Sql>) => Promise<Run>;

const onPostgres =
  (bench: (version: Version, db: Sql) => Promise<Run>): Bench =>
  async (version, openDb) =>
    bench(version, await openDb());

export const benches: Record<string, Bench> = {
  'rate-limit': rateLimit,
  'error-hook': errorHook,
  'route-focus': routeFocus,
  'weak-etag': weakEtag,
  'insert-then-act': onPostgres(insertThenAct),
  'hook-fails-open': hookFailsOpen,
  'outbox-order': onPostgres(outboxOrder),
  'grace-window': onPostgres((version, db) => graceWindow(version, db)),
  'partition-check': onPostgres(partitionCheck),
};
