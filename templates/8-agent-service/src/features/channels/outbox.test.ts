import { spyOn, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { begin, db, until } from "../../app.fake.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { deliver, type Sent } from "./outbox.server.ts";
import { channelPosts } from "./tables.server.ts";

/** A post whose first sender takes so long that a second one gets it. `says` is what each of them comes back with. */
async function late(says: [Sent, Sent]) {
  await db.delete(channelPosts);
  const { id } = await begin("Hello", {}, { person: "ada" });
  await until(id, "done", { person: "ada" });
  const [run] = await db.select({ id: runs.id }).from(runs).where(eq(runs.threadId, id));
  const [thread] = await db.select({ owner: threads.userId }).from(threads).where(eq(threads.id, id));
  const owner = thread!.owner;
  const channel = owner.split("/")[0]!;
  await db.insert(channelPosts).values({ owner, run: run!.id, task: id, kind: "text", text: "Hi" });
  const held = Promise.withResolvers<void>();
  const first = deliver(db, channel, () => held.promise.then(() => says[0]));
  while (!(await db.select().from(channelPosts)).some(({ tries }) => tries === 1)) await Bun.sleep(1);
  await db.update(channelPosts).set({ after: sql`now()` });
  expect(await deliver(db, channel, () => Promise.resolve(says[1]))).toBe(1);
  held.resolve();
  await first;
  const [post] = await db.select().from(channelPosts);
  return [post!.state, post!.after.getTime() - Date.now() > 60_000];
}

test("a sender that comes back late says what it did, and overrules nobody", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  // It arrived, so nobody sends it again.
  expect(await late(["done", { again: 1 }])).toEqual(["done", false]);
  // It didn't, and the other one brought it.
  expect(await late(["failed", "done"])).toEqual(["done", false]);
  // The other one says when it is tried again.
  expect(await late([{ again: 500 }, { again: 1 }])).toEqual(["todo", false]);
  expect(await late(["failed", { again: 1 }])).toEqual(["todo", false]);
  quiet.mockRestore();
});
