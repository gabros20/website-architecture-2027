// Two ways to save how things are at Stripe, when several events arrive at once and in any order. The delays are made up.
// MODEL_URL=postgres://… bun docs/research/selling/race.ts
import { SQL } from "bun";

const sql = new SQL(process.env.MODEL_URL!, { max: 40 });
await sql.unsafe(`
drop table if exists plain, numbered, grants; drop sequence if exists asks;
create table plain (id int primary key, state int);
create table numbered (id int primary key, state int, asked bigint not null);
create sequence asks;
create table grants (source text primary key, owner text, "left" int check ("left" >= 0), ends timestamptz);
`);
const wait = (most: number) => new Promise((done) => setTimeout(done, Math.random() * most));
type Save = (id: number, ask: () => Promise<number>) => Promise<unknown>;

/** Four changes in a few milliseconds. Each sends an event, and an answer is a moment old when it arrives. */
async function customer(id: number, save: Save) {
  let state = 0;
  const ask = async () => {
    await wait(15);
    const now = state;
    await wait(25);
    return now;
  };
  const events: Promise<unknown>[] = [];
  for (state = 1; ; state++) {
    events.push(wait(12).then(() => save(id, ask)));
    await wait(8);
    if (state === 4) break;
  }
  await Promise.all(events);
}

const ways: Record<string, Save> = {
  /** Ask and save the answer. */
  plain: async (id, ask) => {
    const state = await ask();
    await sql`insert into plain values (${id}, ${state}) on conflict (id) do update set state = excluded.state`;
  },
  /** Take a number, ask, and save only when nobody with a later number was faster. */
  numbered: async (id, ask) => {
    const [{ n }] = await sql`select nextval('asks') n`;
    const state = await ask();
    await sql`insert into numbered values (${id}, ${state}, ${n}) on conflict (id) do update
      set state = excluded.state, asked = excluded.asked where numbered.asked < excluded.asked`;
  },
};
const ALL = 2000;
for (const [name, save] of Object.entries(ways)) {
  for (let from = 0; from < ALL; from += 100)
    await Promise.all(Array.from({ length: 100 }, (_, n) => customer(from + n, save)));
  const [{ wrong }] = await sql.unsafe(`select count(*)::int wrong from ${name} where state <> 4`);
  console.log(`${name}: ${wrong} of ${ALL} customers end with an old state`);
}

/** 30 clicks at once, 3 credits each, on 7 that end tomorrow, 50 for good and 100 that are over. 19 can go through. */
const spend = (owner: string, amount: number) =>
  sql.begin(async (tx) => {
    const rows = await tx`select source, "left" from grants where owner = ${owner} and (ends is null or ends > now()) order by ends nulls last for update`;
    if (rows.reduce((sum: number, row: any) => sum + row.left, 0) < amount) return false;
    let open = amount;
    for (const { source, left } of rows) {
      const some = Math.min(open, left);
      if (some) await tx`update grants set "left" = "left" - ${some} where source = ${source}`;
      open -= some;
    }
    return true;
  });
let wrong = 0;
for (let n = 0; n < 60; n++) {
  const owner = `user:${n}`;
  await sql`insert into grants values (${`${n}a`}, ${owner}, 7, now() + interval '1 day'), (${`${n}b`}, ${owner}, 50, null), (${`${n}c`}, ${owner}, 100, now() - interval '1 day')`;
  const paid = (await Promise.all(Array.from({ length: 30 }, () => spend(owner, 3)))).filter(Boolean).length;
  const [{ left }] = await sql`select sum("left")::int "left" from grants where owner = ${owner}`;
  if (paid !== 19 || left !== 100) wrong++;
}
console.log(`credits: ${wrong} of 60 people with a wrong sum`);
await sql.end();
