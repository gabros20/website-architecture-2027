// A small model of the atoms `access` and `credits` from docs/selling.md, to find out whether every format of selling can
// be said with them. Not for production: the recipes are written from it. Time is an argument, so a year takes no time.
import { SQL } from "bun";

export const sql = new SQL(process.env.MODEL_URL!, { max: 30 });
type Db = typeof sql;

export const setUp = () =>
  sql.unsafe(`
drop table if exists access, credits, spent;
create table access (
  source text not null, owner text not null, what text not null,
  starts timestamptz not null, ends timestamptz,           -- null: for good
  why text, primary key (source, what, starts));
create table credits (
  source text not null, owner text not null, kind text not null,
  amount int not null, used int not null default 0,        -- used may be more: a team that goes from 5 seats to 3
  ends timestamptz, primary key (source, kind));
create table spent (id uuid not null, source text not null, kind text not null, amount int not null, primary key (id, source));
`);

export interface Gives {
  access?: string[];
  credits?: Record<string, number>;
  starts?: Date;
  ends?: Date | null;
}

/** Sets what one source gives, and what it no longer gives is over. The same call twice changes nothing. After a break a
 * new row begins, so the gap stays visible. `buyer` counts once: whoever was handed the source since then keeps it. */
export const give = (source: string, buyer: string, gives: Gives, now: Date, db: Db = sql) =>
  db.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${source}))`;
    const { starts = now, ends = null } = gives;
    const [had] = await tx`select owner from access where source = ${source} union select owner from credits where source = ${source} limit 1`;
    const owner = had?.owner ?? buyer;
    const over = (list: string[]) => sql.array(list.length ? list : [""], "text");
    await tx`update access set ends = ${now}, why = 'no longer part of it' where source = ${source}
      and what <> all(${over(gives.access ?? [])}) and (ends is null or ends > ${now})`;
    await tx`update credits set amount = least(amount, used) where source = ${source} and kind <> all(${over(Object.keys(gives.credits ?? {}))})`;
    for (const what of gives.access ?? []) {
      const kept = await tx`update access set ends = ${ends} where source = ${source} and what = ${what}
        and (ends is null or ends > ${now}) and why is null returning 1`;
      if (!kept.length) await tx`insert into access values (${source}, ${owner}, ${what}, ${starts}, ${ends})`;
    }
    for (const [kind, amount] of Object.entries(gives.credits ?? {}))
      await tx`insert into credits values (${source}, ${owner}, ${kind}, ${amount}, 0, ${ends})
        on conflict (source, kind) do update set amount = excluded.amount, ends = excluded.ends`;
  });

/** From now on this source gives nothing. `undo` is for money that went back: as if it had never been. */
export const end = (source: string, why: string, now: Date, undo = false) =>
  sql.begin(async (tx) => {
    await tx`update access set ends = case when ${undo} then starts else greatest(starts, ${now}) end, why = ${why}
      where source = ${source} and (ends is null or ends > ${now} or ${undo})`;
    await tx`update credits set amount = least(amount, used), ends = ${now} where source = ${source}`;
  });

/** Whether one of these names may use it: a person is also their team, and everyone. `at` can be the day an issue came out. */
export const may = async (owners: string[], what: string, at: Date) =>
  (await sql`select 1 from access where owner in ${sql(owners)} and what = ${what} and starts <= ${at} and (ends is null or ends > ${at}) limit 1`)
    .length === 1;

/** Since when, for lessons that open one after the other. */
export const since = async (owners: string[], what: string, at: Date): Promise<Date | undefined> =>
  (await sql`select min(starts) starts from access where owner in ${sql(owners)} and what = ${what} and starts <= ${at} and (ends is null or ends > ${at})`)[0]
    .starts ?? undefined;

/** Takes credits, the ones that end first go first. The id makes a second click harmless. False: too few. */
export const spend = (id: string, owner: string, kind: string, amount: number, now: Date, then?: (tx: any, source: string) => Promise<unknown>) =>
  sql.begin(async (tx) => {
    const rows = await tx`select source, amount - used "left" from credits where owner = ${owner} and kind = ${kind}
      and (ends is null or ends > ${now}) order by ends nulls last, source for update`;
    if ((await tx`select 1 from spent where id = ${id}`).length) return true;
    // Less than nothing in one source counts too, or a team with too many members could add one more.
    if (rows.reduce((sum: number, row: any) => sum + row.left, 0) < amount) return false;
    let open = amount;
    for (const { source, left } of rows) {
      const some = Math.min(open, left);
      if (some <= 0) continue;
      await tx`update credits set used = used + ${some} where source = ${source} and kind = ${kind}`;
      await tx`insert into spent values (${id}, ${source}, ${kind}, ${some})`;
      open -= some;
    }
    await then?.(tx, rows[0]!.source);
    return true;
  });

/** Gives credits back to where they came from: all, or what an answer didn't need. */
export const giveBack = (id: string, amount = Infinity) =>
  sql.begin(async (tx) => {
    let open = amount;
    for (const row of await tx`select * from spent where id = ${id} order by source desc for update`) {
      const some = Math.min(open, row.amount);
      if (some <= 0) break;
      await tx`update credits set used = used - ${some} where source = ${row.source} and kind = ${row.kind}`;
      if (some === row.amount) await tx`delete from spent where id = ${id} and source = ${row.source}`;
      else await tx`update spent set amount = amount - ${some} where id = ${id} and source = ${row.source}`;
      open -= some;
    }
  });

export const left = async (owner: string, kind: string, now: Date): Promise<number> =>
  (await sql`select coalesce(sum(amount - used), 0)::int n from credits where owner = ${owner} and kind = ${kind} and (ends is null or ends > ${now})`)[0].n;

/** Hands over everything that one name owns to another. A code is an owner whose name is a secret. Works once. */
export const pass = (from: string, to: string) =>
  sql.begin(async (tx) => {
    // In the same order as `give`, or an event at this moment brings the old name back.
    for (const { source } of await tx`select source from access where owner = ${from} union select source from credits where owner = ${from} order by 1`)
      await tx`select pg_advisory_xact_lock(hashtext(${source}))`;
    const access = await tx`update access set owner = ${to} where owner = ${from} returning 1`;
    const credits = await tx`update credits set owner = ${to} where owner = ${from} returning 1`;
    return access.length + credits.length > 0;
  });
