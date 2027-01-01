import type { Seed } from "../../../scripts/fill.ts";
import { staff } from "../../../src/features/staff/tables.server.ts";
import { boss } from "../staff.ts";

const seed: Seed = async (db, register) => db.insert(staff).values({ id: await register(boss) });
export default seed;
