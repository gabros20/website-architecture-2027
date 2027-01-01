import { expect, test } from "bun:test";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { runs } from "./tables.server.ts";
import { listen, talk } from "./talk.server.ts";

const from = (run: string) => new Request(`http://localhost/api/chat?run=${run}`);
test("only an answer that is there, and only one's own, can be listened to", async () => {
  const db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
  const question = { id: crypto.randomUUID(), threadId: crypto.randomUUID(), text: "vermilion ink?" };
  // Before the question has arrived, an empty answer would look like a broken connection, and the page would try for ever.
  expect((await listen(db, "ada", from(question.id))).status).toBe(404);
  expect((await listen(db, "ada", from("nothing"))).status).toBe(404);
  const ask = () =>
    talk(db, "ada", new Request("http://localhost", { method: "POST", body: JSON.stringify(question) }));
  await (await ask()).text();
  expect(await (await listen(db, "ada", from(question.id))).text()).toContain("vermilion");
  expect((await listen(db, "ben", from(question.id))).status).toBe(404);
  // The same question again is the same answer.
  expect(await (await ask()).text()).toContain("vermilion");
  expect(await db.$count(runs)).toBe(1);
});
