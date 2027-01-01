import type { Seed } from "../../../scripts/fill.ts";
import { end, give, spend } from "../../../src/features/access/store.server.ts";
import { owner } from "../owner.ts";

const seed: Seed = async (db, register) => {
  const name = `user:${await register(owner)}`;
  await give(db, "trial:olive", name, {
    access: ["plan:pro"],
    credits: { picture: 1500 },
    ends: new Date(Date.now() + 14 * 86_400_000),
  });
  await give(db, "bought:1", name, { access: ["course:first"] });
  await end(db, "bought:1", "refunded");
  await spend(db, { id: crypto.randomUUID(), owner: name, kind: "picture", amount: 3 }, null);
};
export default seed;
