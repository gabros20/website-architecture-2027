import { symmetricEncrypt } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import type { Seed } from "../../../scripts/fill.ts";
import { user } from "../../../src/features/account/tables.server.ts";
import { twoFactor } from "../../../src/features/second-step/tables.server.ts";
import { staff } from "../../../src/features/staff/tables.server.ts";
import { env } from "../../../src/server/env.server.ts";
import { secretIn } from "../../../scripts/code.ts";
import { boss, KEY } from "../staff.ts";

const hide = (data: string) => symmetricEncrypt({ key: env().BETTER_AUTH_SECRET, data });

const seed: Seed = async (db, register) => {
  const id = await register(boss);
  const [secret, backupCodes] = await Promise.all([hide(secretIn(KEY).toString()), hide("[]")]);
  await db.insert(twoFactor).values({ id, userId: id, secret, backupCodes, verified: true });
  await db.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, id));
  await db.insert(staff).values({ id });
};
export default seed;
