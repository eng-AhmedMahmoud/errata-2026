import { bad, good, plain, type Run, type Sql, type Step, type Version } from '../types.ts';

/** Every bench starts from an empty public schema. */
async function reset(db: Sql) {
  await db.exec('RESET ROLE; DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
}

/** 18 Nov: the marker is written before the email, so a crash between them loses the email. */
export async function insertThenAct(version: Version, db: Sql): Promise<Run> {
  await reset(db);
  await db.exec(`CREATE TABLE processed_messages (
    message_id text PRIMARY KEY,
    status     text NOT NULL DEFAULT 'pending',
    claimed_at timestamptz NOT NULL DEFAULT now()
  )`);
  const emails: string[] = [];
  const claim =
    version === 'published'
      ? `INSERT INTO processed_messages (message_id) VALUES ($1)
           ON CONFLICT DO NOTHING RETURNING message_id`
      : `INSERT INTO processed_messages AS p (message_id) VALUES ($1)
           ON CONFLICT (message_id) DO UPDATE SET claimed_at = now()
             WHERE p.status = 'pending' AND p.claimed_at < now() - interval '30 seconds'
         RETURNING message_id`;

  type Delivery = { did: string; acknowledged: boolean };
  const consume = async (crash = false): Promise<Delivery> => {
    const { rows } = await db.query(claim, ['msg_1']);
    if (rows.length === 0) {
      const seen = await db.query<{ status: string }>('SELECT status FROM processed_messages WHERE message_id = $1', ['msg_1']);
      if (version === 'published' || seen.rows[0]?.status === 'sent') return { did: 'skipped as already handled', acknowledged: true };
      return { did: 'claimed but not sent, so the queue must try again', acknowledged: false };
    }
    if (crash) return { did: 'row written, then the process dies', acknowledged: false };
    emails.push('receipt');
    if (version === 'corrected') {
      await db.query(`UPDATE processed_messages SET status = 'sent' WHERE message_id = $1`, ['msg_1']);
    }
    return { did: 'email sent', acknowledged: true };
  };

  // The queue delivers until a delivery is acknowledged. The second one comes at once, the third a minute later.
  const steps: Step[] = [];
  let acknowledged = false;
  for (let n = 1; n <= 3 && !acknowledged; n++) {
    if (n === 3) {
      await db.exec(`UPDATE processed_messages SET claimed_at = claimed_at - interval '1 minute'`);
      steps.push(plain('A minute passes, and the claim expires.'));
    }
    const delivery = await consume(n === 1);
    acknowledged = delivery.acknowledged;
    steps.push((acknowledged ? (emails.length ? good : bad) : plain)(`Delivery ${n}: ${delivery.did}`));
  }
  if (emails.length) steps.push(plain(`A duplicate arrives: ${(await consume()).did}`));

  const holds = acknowledged && emails.length === 1;
  steps.push((holds ? good : bad)(`Receipts sent: ${emails.length}`));
  return { holds, verdict: holds ? 'One receipt, once.' : 'The customer never gets a receipt.', steps };
}

/** 27 Nov: one failed publish backs off alone, and later events for the same order overtake it. */
export async function outboxOrder(version: Version, db: Sql): Promise<Run> {
  await reset(db);
  await db.exec(`CREATE TABLE outbox (
    id              int         PRIMARY KEY,
    aggregate_id    text        NOT NULL,
    event_type      text        NOT NULL,
    created_at      timestamptz NOT NULL,
    published_at    timestamptz,
    attempts        int         NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT now()
  );
  INSERT INTO outbox (id, aggregate_id, event_type, created_at) VALUES
    (1, 'order-1', 'order.created', now() - interval '4 seconds'),
    (2, 'order-1', 'order.paid',    now() - interval '3 seconds'),
    (3, 'order-2', 'order.created', now() - interval '2 seconds'),
    (4, 'order-1', 'order.shipped', now() - interval '1 second');`);

  const inOrder =
    version === 'published'
      ? ''
      : `AND NOT EXISTS (
           SELECT 1 FROM outbox older
            WHERE older.aggregate_id = o.aggregate_id
              AND older.published_at IS NULL
              AND older.created_at < o.created_at)`;

  type Row = { id: number; aggregate_id: string; event_type: string };
  const delivered: Row[] = [];
  const steps: Step[] = [];
  let timeouts = 1; // the broker times out once, on the very first publish

  for (let round = 1; round <= 6; round++) {
    const { rows } = await db.query<Row>(
      `SELECT id, aggregate_id, event_type FROM outbox o
        WHERE published_at IS NULL AND next_attempt_at <= now() ${inOrder}
        ORDER BY created_at LIMIT 50 FOR UPDATE SKIP LOCKED`,
    );
    for (const row of rows) {
      if (timeouts > 0) {
        timeouts--;
        await db.query(
          `UPDATE outbox SET attempts = attempts + 1,
                  next_attempt_at = now() + least(power(2, attempts), 300) * interval '1 second'
            WHERE id = $1`,
          [row.id],
        );
        steps.push(plain(`Round ${round}: ${row.aggregate_id} ${row.event_type}, broker timeout, back off`));
        continue;
      }
      delivered.push(row);
      await db.query('UPDATE outbox SET published_at = now() WHERE id = $1', [row.id]);
      steps.push(plain(`Round ${round}: ${row.aggregate_id} ${row.event_type}, delivered`));
    }
    // Let two seconds pass without making the reader wait
    await db.exec(`UPDATE outbox SET next_attempt_at = next_attempt_at - interval '2 seconds'`);
  }

  const order1 = delivered.filter((row) => row.aggregate_id === 'order-1');
  const names = order1.map((row) => row.event_type.replace('order.', ''));
  const holds = names.join() === 'created,paid,shipped' && delivered.length === 4;
  steps.push((holds ? good : bad)(`The consumer sees order-1 as: ${names.join(', ')}`));
  return {
    holds,
    verdict: holds ? 'Order kept, and order-2 did not wait.' : 'With one relay, order-1 was paid and shipped before it was created.',
    steps,
  };
}

/** 1 Dec: a stolen token replayed inside the grace window starts its own chain. */
export async function graceWindow(version: Version, db: Sql, firstToRefresh: 'user' | 'thief' = 'user'): Promise<Run> {
  await reset(db);
  await db.exec(`CREATE TABLE refresh_tokens (
    family_id  int   NOT NULL,
    token_hash bytea NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
    rotated_at timestamptz,
    revoked_at timestamptz
  )`);
  const HASH = `sha256(convert_to($1, 'UTF8'))`;
  let serial = 0;

  const issue = async (family: number) => {
    if (version === 'corrected') {
      await db.query(
        `UPDATE refresh_tokens SET revoked_at = now()
          WHERE family_id = $1 AND rotated_at IS NULL AND revoked_at IS NULL
            AND created_at < now() - interval '10 seconds'`,
        [family],
      );
    }
    const raw = `demo-${++serial}`;
    await db.query(`INSERT INTO refresh_tokens (token_hash, family_id) VALUES (${HASH}, $2)`, [raw, family]);
    return raw;
  };

  const rotate = async (raw: string): Promise<string | null> => {
    const consumed = await db.query<{ family_id: number }>(
      `UPDATE refresh_tokens SET rotated_at = now()
        WHERE token_hash = ${HASH} AND rotated_at IS NULL AND revoked_at IS NULL AND expires_at > now()
        RETURNING family_id`,
      [raw],
    );
    if (consumed.rows[0]) return issue(consumed.rows[0].family_id);
    // Corrected: a retired token that comes back counts as reuse too
    const used = version === 'published' ? 'rotated_at IS NOT NULL' : '(rotated_at IS NOT NULL OR revoked_at IS NOT NULL)';
    const { rows } = await db.query<{ family_id: number; used: boolean; in_grace: boolean }>(
      `SELECT family_id, ${used} AS used,
              rotated_at > now() - interval '10 seconds' AND revoked_at IS NULL AND expires_at > now() AS in_grace
         FROM refresh_tokens WHERE token_hash = ${HASH}`,
      [raw],
    );
    const seen = rows[0];
    if (seen?.in_grace) return issue(seen.family_id);
    if (seen?.used) {
      await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL', [seen.family_id]);
    }
    return null;
  };

  const wait = (seconds: number) =>
    db.exec(`UPDATE refresh_tokens SET created_at = created_at - interval '${seconds} seconds',
      expires_at = expires_at - interval '${seconds} seconds', rotated_at = rotated_at - interval '${seconds} seconds'`);

  const login = await issue(1);
  await wait(60);
  const held: Record<'user' | 'thief', string | null> = { user: await rotate(login), thief: null };
  await wait(5);
  held.thief = await rotate(login);
  const steps: Step[] = [
    plain('The user refreshes. Five seconds later a thief replays the old token.'),
    plain(`The thief gets ${held.thief ? 'a working token, because the grace window is open' : 'nothing'}.`),
  ];

  const turns = firstToRefresh === 'user' ? (['user', 'thief'] as const) : (['thief', 'user'] as const);
  const refreshes = { user: 0, thief: 0 };
  for (let minute = 1; minute <= 5; minute++) {
    await wait(60);
    for (const who of turns) {
      const token = held[who];
      if (!token) continue;
      held[who] = await rotate(token);
      if (held[who]) refreshes[who]++;
    }
  }
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM refresh_tokens WHERE revoked_at IS NOT NULL');
  const revoked = rows[0]?.n ?? 0;
  const holds = !held.thief;
  steps.push(
    plain('Both refresh once a minute for five minutes.'),
    plain(`Refreshes that worked: user ${refreshes.user}, thief ${refreshes.thief}.`),
    (holds ? good : bad)(`Tokens revoked: ${revoked}`),
  );
  return {
    holds,
    verdict: holds ? 'The thief is locked out, and the user signs in again.' : 'Two people share one session, and nothing notices.',
    steps,
  };
}

/** 7 Dec: the CI check looks at ordinary tables, and a partitioned parent is not one. */
export async function partitionCheck(version: Version, db: Sql): Promise<Run> {
  await reset(db);
  const A = '00000000-0000-0000-0000-00000000000a';
  const B = '00000000-0000-0000-0000-00000000000b';
  const protect = (table: string) => `
    ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;
    ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;
    CREATE POLICY tenant ON ${table}
      USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);`;
  await db.exec(`
    DO $$ BEGIN CREATE ROLE app_user NOBYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    CREATE TABLE invoices (tenant_id uuid NOT NULL, total int NOT NULL, year int NOT NULL) PARTITION BY RANGE (year);
    CREATE TABLE invoices_2026 PARTITION OF invoices FOR VALUES FROM (2026) TO (2027);
    INSERT INTO invoices VALUES ('${A}', 100, 2026), ('${B}', 900, 2026);
    ${protect('invoices_2026')}
    GRANT USAGE ON SCHEMA public TO app_user;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO app_user;`);

  const check = async () =>
    (
      await db.query<{ relname: string }>(
        `SELECT relname FROM pg_class
          WHERE relnamespace = 'public'::regnamespace
            AND ${version === 'published' ? `relkind = 'r'` : `relkind IN ('r', 'p')`}
            AND (NOT relrowsecurity OR NOT relforcerowsecurity)`,
      )
    ).rows.map((row) => row.relname);

  const readAsTenantA = async () => {
    await db.exec(`BEGIN; SET LOCAL ROLE app_user; SELECT set_config('app.tenant_id', '${A}', true);`);
    const { rows } = await db.query<{ foreign: number }>(
      `SELECT count(*) FILTER (WHERE tenant_id <> '${A}')::int AS foreign FROM invoices`,
    );
    await db.exec('COMMIT');
    return rows[0]?.foreign ?? 0;
  };

  const steps: Step[] = [plain('The policy is on the partition. Someone forgot the partitioned parent.')];
  const flagged = await check();
  steps.push((flagged.length ? good : bad)(`CI check: ${flagged.length ? `fails, names ${flagged.join(', ')}` : 'passes, no unprotected tables'}`));
  if (flagged.includes('invoices')) {
    await db.exec(protect('invoices'));
    steps.push(plain('The build stops, so the policy is added to the parent.'));
  }
  const leaked = await readAsTenantA();
  steps.push((leaked ? bad : good)(`Tenant A reads invoices: ${leaked} row${leaked === 1 ? '' : 's'} of tenant B`));
  const holds = leaked === 0;
  return { holds, verdict: holds ? 'The gap is caught before release.' : 'CI is green and tenant A can read tenant B.', steps };
}
