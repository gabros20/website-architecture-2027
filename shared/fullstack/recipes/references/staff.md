# Staff

The people who run the product: they look up an account, suspend one, answer a complaint. This is about the whole product. Rights inside one customer's team are in [teams.md](teams.md).

- Being staff is a row in a table of its own, not a field of the account. No form and no call to the login service can reach it.
- No page makes somebody staff. Do it in the database: `insert into staff (id) select id from "user" where email = '…' and email_verified`.
- Every query asks whether the person is staff, in the query itself. For everybody else the pages answer 404, so nobody learns they exist.
- Suspending somebody ends their sessions and stops the next login, also through Google. What works in their name without a login stops too: API keys, connected apps and schedules ask `mayAct` in `features/account/acting.server.ts`. The pages ask nothing, so it costs them nothing.
- What staff do is written down in the same transaction, with [history.md](history.md): `historyOf(db, "user:<id>")`.

## What is in it

| | |
| --- | --- |
| Brings along | [history](history.md) |
| Used by | [booking](booking.md), [forms](forms.md) |
| Pages | none |
| Tables | `staff`, `suspensions` |
| To call from your code | `asStaff`, `isStaff`, `people`, `restore`, `suspend` |
| Adds itself to | `server/stops.ts` |
| Tests | `src/features/staff/store.test.ts` |

## Where it stops

- There are no pages. Here are the queries for finding, suspending and letting somebody in again.
- Everybody on the staff may do the same.
- The search gives 50 people.
- An answer or a job that had begun before the suspension is finished.
- **What somebody pays for goes on.** Suspending is about what they do, and their money is a decision of its own. They can't get in to cancel, so end the plan at Stripe, and give money back if that is right. Withdrawing works without a login.
- Signing in as somebody else to see their screen is a big right, and it isn't here. If support needs it, use the `admin` plugin of Better Auth, which ends such a session by itself, and write it into the history.

## Build on it

- **A page for staff:** guard it with `isStaff()` and answer 404.
- **Another thing that staff may do** is a query with `asStaff(db, staffId)` in its `where`, and a `note` in the same transaction.
- **Two kinds of staff** are a column in `staff` that `asStaff` asks for.
- **Keep:** nobody becomes staff through a page.

## The code

```ts title="src/features/staff/tables.server.ts"
import { pgTable, text } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";

/** The id of the account. One row for each person at most. */
const person = () =>
  text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" });

export const staff = pgTable("staff", { id: person(), createdAt: created });

export const suspensions = pgTable("suspensions", { id: person(), reason: text().notNull(), createdAt: created });
```

```ts title="src/features/staff/store.server.ts"
import { and, desc, eq, exists, ilike, or } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { session, user } from "../account/tables.server.ts";
import { note } from "../history/store.server.ts";
import { staff, suspensions } from "./tables.server.ts";

/** For the `where` of every query that only staff may ask. */
export const asStaff = (db: Db, id: string) => exists(db.select().from(staff).where(eq(staff.id, id)));

/** For the menu and the guard of the pages. The queries below ask again. */
export const isStaff = async (db: Db, id: string) => (await db.$count(staff, eq(staff.id, id))) > 0;

const literal = (text: string) => text.replace(/[\\%_]/g, "\\$&");

/** The newest accounts, or those whose name or address has `q` in it. Empty for everybody who isn't staff. */
export const people = (db: Db, staffId: string, q = "") =>
  db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      confirmed: user.emailVerified,
      createdAt: user.createdAt,
      suspended: suspensions.reason,
    })
    .from(user)
    .leftJoin(suspensions, eq(suspensions.id, user.id))
    .where(
      and(
        asStaff(db, staffId),
        q ? or(ilike(user.name, `%${literal(q)}%`), ilike(user.email, `%${literal(q)}%`)) : undefined,
      ),
    )
    .orderBy(desc(user.createdAt), desc(user.id))
    .limit(50);

/** Ends every session and stops the next login. False when nothing happened. Staff can't be suspended. */
export const suspend = (db: Db, staffId: string, userId: string, reason: string) =>
  db.transaction(async (tx) => {
    if (!(await isStaff(tx, staffId)) || (await isStaff(tx, userId))) return false;
    const found = await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
    if (found.length === 0) return false;
    const now = await tx.insert(suspensions).values({ id: userId, reason }).onConflictDoNothing().returning();
    if (now.length === 0) return false;
    await tx.delete(session).where(eq(session.userId, userId));
    await note(tx, { who: `user:${staffId}`, did: "suspend", about: `user:${userId}` });
    return true;
  });

export const restore = (db: Db, staffId: string, userId: string) =>
  db.transaction(async (tx) => {
    const gone = await tx
      .delete(suspensions)
      .where(and(eq(suspensions.id, userId), asStaff(tx, staffId)))
      .returning();
    if (gone.length === 0) return false;
    await note(tx, { who: `user:${staffId}`, did: "restore", about: `user:${userId}` });
    return true;
  });
```

```ts title="src/features/staff/stops.server.ts"
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { suspensions } from "./tables.server.ts";

/** For what works in somebody's name without a login: their API keys, apps and schedules stop too. */
export const isSuspended = async (db: Db, userId: string) =>
  (await db.$count(suspensions, eq(suspensions.id, userId))) > 0;
```

```ts title="src/features/staff/no-suspended.server.ts"
import { type BetterAuthPlugin, getCurrentAdapter } from "better-auth";
import { APIError } from "better-auth/api";

/** A plugin for the login. Runs before every new session, whichever way somebody signs in. */
export const noSuspended = () =>
  ({
    id: "no-suspended",
    // The login compares this with `suspensions` in tables.server.ts, and refuses to start when they differ.
    schema: { suspensions: { fields: { reason: { type: "string", required: true } } } },
    init: ({ adapter }) => ({
      options: {
        databaseHooks: {
          session: {
            create: {
              before: async ({ userId }) => {
                // The login may be in the middle of a transaction. Asking through `db` would wait for a second
                // connection while it holds the first, and with enough visitors for ever.
                const now = await getCurrentAdapter(adapter);
                if ((await now.count({ model: "suspensions", where: [{ field: "id", value: userId }] })) > 0)
                  throw new APIError("FORBIDDEN", { code: "suspended", message: "Suspended" });
              },
            },
          },
        },
      },
    }),
  }) satisfies BetterAuthPlugin;
```

```ts title="src/features/staff/store.test.ts"
import { beforeEach, expect, test } from "bun:test";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { authOptions } from "../../server/auth-options.server.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { mayAct } from "../account/acting.server.ts";
import { session, user } from "../account/tables.server.ts";
import { historyOf } from "../history/store.server.ts";
import { noSuspended } from "./no-suspended.server.ts";
import { isStaff, people, restore, suspend } from "./store.server.ts";
import { staff } from "./tables.server.ts";

const password = "correct horse battery";
let db: Db;
let ids: Record<"ada" | "ben" | "eve", string>;

const login = () => betterAuth({ ...authOptions(db), plugins: [noSuspended()], logger: { disabled: true } });
const signIn = (name: string) => login().api.signInEmail({ body: { email: `${name}@example.com`, password } });

const join = async (name: string) =>
  (await login().api.signUpEmail({ body: { name, email: `${name}@example.com`, password } })).user.id;

beforeEach(async () => {
  db = await openPglite("memory");
  ids = { ada: await join("ada"), ben: await join("ben"), eve: await join("eve") };
  await db.insert(staff).values({ id: ids.ada });
});

test("only staff see people, and a search takes % as a sign", async () => {
  expect(await isStaff(db, ids.eve)).toBe(false);
  expect(await people(db, ids.eve)).toEqual([]);
  expect(await people(db, ids.ada)).toHaveLength(3);
  expect((await people(db, ids.ada, "BEN@")).map((one) => one.id)).toEqual([ids.ben]);
  expect(await people(db, ids.ada, "%")).toEqual([]);
});

test("a suspended person is out at once and can't come back, until somebody restores them", async () => {
  expect(await suspend(db, ids.ada, ids.ben, "Spam")).toBe(true);
  expect(await db.$count(session, eq(session.userId, ids.ben))).toBe(0);
  await expect(signIn("ben")).rejects.toMatchObject({ body: { code: "suspended" } });
  expect((await signIn("eve")).user.id).toBe(ids.eve);
  // What works in their name without a login asks this.
  expect([await mayAct(db, ids.ben), await mayAct(db, ids.eve)]).toEqual([false, true]);
  expect(await restore(db, ids.ada, ids.ben)).toBe(true);
  expect((await signIn("ben")).user.id).toBe(ids.ben);
  expect(await mayAct(db, ids.ben)).toBe(true);
});

test("nobody else can suspend or restore, and staff can't be suspended", async () => {
  expect(await suspend(db, ids.eve, ids.ben, "Envy")).toBe(false);
  await suspend(db, ids.ada, ids.ben, "Spam");
  expect(await restore(db, ids.eve, ids.ben)).toBe(false);
  expect(await suspend(db, ids.ada, ids.ada, "By mistake")).toBe(false);
  expect(await suspend(db, ids.ada, "nobody", "By mistake")).toBe(false);
});

test("what staff did stays when the account is deleted, and two clicks are one act", async () => {
  await Promise.all([suspend(db, ids.ada, ids.ben, "Spam"), suspend(db, ids.ada, ids.ben, "Spam")]);
  await db.delete(user).where(eq(user.id, ids.ben));
  expect(await historyOf(db, `user:${ids.ben}`)).toMatchObject([{ who: `user:${ids.ada}`, did: "suspend" }]);
});
```

Without its line in the plugins, a suspended person signs in again:

```ts into="src/server/auth.server.ts" before="import { authOptions"
import { noSuspended } from "../features/staff/no-suspended.server.ts";
```

```ts into="src/server/auth.server.ts" after="plugins: ["
noSuspended(), 
```

```ts into="src/words/en.ts" after="  problems: {"
    suspended: "This account is closed. Write to us if you think that's a mistake.",
```

```ts into="src/words/hu.ts" after="  problems: {"
    suspended: "Ezt a fiókot lezártuk. Írj nekünk, ha szerinted tévedés.",
```

The browser tests need somebody from the staff, and no page can make one. `bun run preview` runs this file before the server starts:

```ts title="tests/e2e/seed.ts"
// What the browser tests find in the database when they begin. Only `bun run preview` calls it: bun tests/e2e/seed.ts <folder>
import { betterAuth } from "better-auth";
import { staff } from "../../src/features/staff/tables.server.ts";
import { authOptions } from "../../src/server/auth-options.server.ts";
import { openPglite } from "../../src/server/pglite.server.ts";
import { boss } from "./staff.ts";

const db = await openPglite(process.argv[2]!);
const { user } = await betterAuth(authOptions(db)).api.signUpEmail({ body: boss });
await db.insert(staff).values({ id: user.id });
await db.execute(`update "user" set email_verified = true`);
process.exit();
```

```ts title="tests/e2e/staff.ts"
import type { Person } from "./person.ts";

/** Somebody who runs the product. seed.ts puts them into the database. */
export const boss: Person = { name: "Grace Boss", email: "boss@example.com", password: "correct horse battery" };
```
