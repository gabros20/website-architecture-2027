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
