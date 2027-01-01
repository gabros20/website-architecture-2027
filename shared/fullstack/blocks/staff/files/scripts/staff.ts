// bun run staff <email> [--remove]: who is on the staff, in the database in DATABASE_URL or in the one of `bun run dev`.
// It is a program and not a page, so nobody can reach it from outside.
import { eq } from "drizzle-orm";
import { user } from "../src/features/account/tables.server.ts";
import { staff } from "../src/features/staff/tables.server.ts";
import { type Db, getDb } from "../src/server/db.server.ts";
import { env } from "../src/server/env.server.ts";

/** What is missing before somebody can be on the staff, or null when they are. */
export async function enlist(db: Db, email: string) {
  const [person] = await db.select().from(user).where(eq(user.email, email.toLowerCase()));
  if (!person) return "Nobody has an account with this address. They sign up like everybody else first.";
  if (!person.emailVerified) return "This address isn't confirmed. They open the link in the mail first.";
  if (!person.twoFactorEnabled) return "They have no second step. They turn it on at /account first.";
  await db.insert(staff).values({ id: person.id }).onConflictDoNothing();
  return null;
}

export async function dismiss(db: Db, email: string) {
  const mine = db.select({ id: user.id }).from(user).where(eq(user.email, email.toLowerCase()));
  const gone = await db.delete(staff).where(eq(staff.id, mine)).returning();
  return gone.length ? null : "Nobody on the staff has this address.";
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const email = args.find((one) => one.includes("@"));
  const isLeaving = args.includes("--remove");
  if (!email || args.length > (isLeaving ? 2 : 1)) {
    console.error("usage: bun run staff <email> [--remove]");
    process.exit(2);
  }
  const { DATABASE_URL, SITE_URL } = env();
  // The database of development lives inside one program. A second one would write into the same files.
  const isBusy = DATABASE_URL.startsWith("pglite:") && (await fetch(SITE_URL).then(Boolean, () => false));
  const problem = isBusy
    ? `Stop \`bun run dev\` first: something answers at ${SITE_URL}, and its database can only be open once.`
    : await (isLeaving ? dismiss : enlist)(await getDb(), email);
  console[problem ? "error" : "log"](problem ?? `${email} is ${isLeaving ? "no longer" : "now"} on the staff.`);
  process.exit(problem ? 1 : 0);
}
