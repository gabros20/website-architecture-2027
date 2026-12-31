import { expect, test } from "bun:test";
import { openPglite } from "../../server/pglite.server.ts";
import { historyOf, note } from "./store.server.ts";

test("a line is there exactly when its change is", async () => {
  const db = await openPglite("memory");
  const line = { who: "user:anna", did: "suspend", about: "user:ada" };
  await note(db, { ...line, more: { reason: "spam" } });
  await note(db, { ...line, about: "user:ben" });
  const change = db.transaction(async (tx) => {
    await note(tx, { ...line, did: "restore" });
    throw new Error("no");
  });
  await expect(change).rejects.toThrow("no");
  expect(await historyOf(db, "user:ada")).toMatchObject([{ ...line, more: { reason: "spam" } }]);
});
