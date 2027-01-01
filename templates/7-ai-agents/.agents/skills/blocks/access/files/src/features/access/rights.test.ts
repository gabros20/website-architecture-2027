import { beforeAll, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { creditsOf, myAccess, rightsOf, spentOf } from "./rights.server.ts";
import { end, give, giveBack, me, newCode, ownerOf, pass, spend } from "./store.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
const days = (n: number) => new Date(Date.now() + n * 86_400_000);

test("a right says where it came from, whether it counts, and why it ended", async () => {
  await give(db, "bought:1", "user:ada", { access: ["course:css"] });
  await give(db, "trial:ada", "user:ada", { access: ["plan:pro"], ends: days(14) });
  await end(db, "bought:1", "Refunded", { undo: true });
  await give(db, "bought:2", "user:eve", { access: ["course:css"] });
  const rights = await rightsOf(db, me("ada"));
  expect(rights.toSorted((a, b) => (a.what < b.what ? -1 : 1))).toMatchObject([
    { what: "course:css", source: "bought:1", why: "Refunded", isOn: false },
    { what: "plan:pro", source: "trial:ada", why: null, isOn: true },
  ]);
});

test("credits say how many are used, on what, and why the rest is gone", async () => {
  await give(db, "bought:3", "user:cat", { credits: { picture: 10, film: 1 } });
  const [first, second, film] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  const picture = { owner: "user:cat", kind: "picture" };
  await spend(db, { ...picture, id: first, amount: 3 }, null);
  await spend(db, { ...picture, id: second, amount: 2 }, null);
  await spend(db, { owner: "user:cat", kind: "film", id: film }, null);
  // One that failed is as if nobody had clicked.
  await giveBack(db, second);
  await end(db, "bought:3", "Refunded");
  const all = await creditsOf(db, me("cat"));
  expect(all).toMatchObject([
    { kind: "film", amount: 1, used: 1, why: "Refunded", isOn: false },
    { kind: "picture", amount: 3, used: 3, why: "Refunded", isOn: false },
  ]);
  const went = await spentOf(db, me("cat"));
  expect(Object.fromEntries(went.map(({ kind, id, amount }) => [kind, { id, amount }]))).toEqual({
    picture: { id: first, amount: 3 },
    film: { id: film, amount: 1 },
  });
  expect(went).toHaveLength(2);
  // The same source again, after a mistake: the old reason is gone.
  await give(db, "bought:3", "user:cat", { credits: { picture: 10 } });
  const again = (await creditsOf(db, me("cat"))).find(({ kind }) => kind === "picture");
  expect(again).toMatchObject({ amount: 10, used: 3, why: null, isOn: true });
});

test("a gift says who gave it, and only to whoever opened it", async () => {
  const code = newCode();
  await give(db, "bought:4", ownerOf(code), { access: ["course:ink"], credits: { picture: 5 } });
  await spend(db, { id: crypto.randomUUID(), owner: ownerOf(code), kind: "picture" }, null);
  await pass(db, ownerOf(code), "user:dan");
  expect(await rightsOf(db, me("dan"))).toMatchObject([{ source: "bought:4", what: "course:ink" }]);
  expect(await spentOf(db, me("dan"))).toMatchObject([{ source: "bought:4", amount: 1 }]);
  for (const ask of [rightsOf, creditsOf, spentOf]) expect(await ask(db, me("eve4"))).toEqual([]);
});

test("what was over already keeps its end and its reason, whatever happens to the source later", async () => {
  await give(db, "sub:5", "user:fay", { access: ["plan:pro"], credits: { picture: 10 } });
  await end(db, "sub:5", "Cancelled");
  const before = [await rightsOf(db, me("fay")), await creditsOf(db, me("fay"))];
  await Bun.sleep(5);
  await give(db, "sub:5", "user:fay", { ends: days(-1) });
  await end(db, "sub:5", "Refunded");
  expect([await rightsOf(db, me("fay")), await creditsOf(db, me("fay"))]).toEqual(before);
});

test("a person sees what they have and what went, and never the number of a purchase", async () => {
  await give(db, "bought:secret-77", "user:hal", { access: ["plan:pro"], credits: { picture: 5 } });
  await give(db, "gift:everyone", "everyone", { access: ["course:free"] });
  await spend(db, { owner: "user:hal", kind: "picture", id: crypto.randomUUID(), amount: 2 }, null);
  const mine = await myAccess(db, "hal");
  expect(mine.rights.map(({ what, from }) => `${what} ${from}`).toSorted()).toEqual([
    "course:free gift",
    "plan:pro bought",
  ]);
  expect(mine.credits).toMatchObject([{ kind: "picture", amount: 5, used: 2, from: "bought", isOn: true }]);
  expect(mine.spent).toMatchObject([{ kind: "picture", amount: 2 }]);
  expect(JSON.stringify(mine)).not.toContain("secret-77");
  expect((await myAccess(db, "gus")).rights).toHaveLength(1);
});
