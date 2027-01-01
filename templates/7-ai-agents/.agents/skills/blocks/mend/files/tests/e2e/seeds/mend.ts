import type { Seed } from "../../../scripts/fill.ts";
import { jobs } from "../../../src/features/jobs/tables.server.ts";

/** One for each browser that runs the tests at the same moment. No version of this project knows such a kind, so the
 * clock leaves them alone. */
const seed: Seed = (db) =>
  db.insert(jobs).values(
    ["desktop", "phone", "safari", "firefox"].map((name) => ({
      kind: `letter-${name}`,
      data: { text: "Dear Ada" },
      due: new Date(Date.now() - 4 * 86_400_000),
      runAt: null,
      until: new Date(Date.now() - 86_400_000),
      tries: 14,
      error: "Error: The post office is closed",
      told: true,
    })),
  );
export default seed;
