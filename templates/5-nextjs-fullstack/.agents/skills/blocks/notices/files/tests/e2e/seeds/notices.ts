import type { Seed } from "../../../scripts/fill.ts";
import { notify } from "../../../src/features/notices/store.server.ts";
import { reader } from "../reader.ts";

const seed: Seed = async (db, register) => {
  for (const screen of ["desktop", "phone"]) {
    // oxlint-disable-next-line no-await-in-loop
    const id = await register(reader(screen));
    // oxlint-disable-next-line no-await-in-loop
    await notify(db, [id], { kind: "invited", team: "Roofers" });
    // oxlint-disable-next-line no-await-in-loop
    await notify(db, [id], { kind: "answered", by: "Ben", question: "When?" });
  }
};
export default seed;
