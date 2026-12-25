import { expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { begin, db, parts, until } from "../../app.fake.ts";
import { user } from "../account/tables.server.ts";
import { callers } from "../callers/tables.server.ts";
import { threads } from "../chat/tables.server.ts";
import { usage } from "../usage/tables.server.ts";
import { closeDoor, forgetVisitors, openFor } from "./visitors.server.ts";

const site = { url: "https://site.example/start", agent: "plain", dollars: 2, secret: "a-secret-only-for-this-test" };
type Door = Awaited<ReturnType<typeof openFor>>;
const headers = { "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" };
const ask = (door: Door, cookie = "") => {
  const body = JSON.stringify({ id: crypto.randomUUID(), text: "Hello" });
  const request = { method: "POST", headers: { ...headers, Cookie: cookie }, body };
  return door(new Request("http://service/api/ai/v1/tasks", request));
};

test("every copy of the service opens the same door, and one that starts later locks nobody out", async () => {
  const [one, two] = [await openFor(site, parts), await openFor(site, parts)];
  const first = await ask(one);
  expect(first.status).toBe(202);
  const cookie = first.headers.get("set-cookie")!.split(";")[0]!;
  const { id } = (await first.json()) as { id: string };
  const seen = await two(
    new Request(`http://service/api/ai/v1/tasks/${id}`, { headers: { ...headers, Cookie: cookie } }),
  );
  expect(seen.status).toBe(200);
  const [row] = await db.select().from(callers).where(eq(callers.name, "visitors"));
  expect(row).toMatchObject({ may: ["read", "work", "for"], dollars: 2 });
  await expect(openFor({ ...site, agent: "nobody" }, parts)).rejects.toThrow('no agent "nobody"');
});

test("without a site its key opens nothing any more", async () => {
  const door = await openFor(site, parts);
  await closeDoor(db);
  const quiet = console.error;
  console.error = () => {};
  expect((await ask(door)).status).toBe(502);
  console.error = quiet;
});

test("a visitor who said nothing for a month is forgotten, with everything they asked, and nobody else is", async () => {
  await db.delete(usage);
  const door = await openFor(site, parts);
  const tasks = [];
  for (let i = 0; i < 3; i++) tasks.push(((await (await ask(door)).json()) as { id: string }).id);
  const own = await begin("Hello");
  await until(own.id, "done");
  while ((await db.select().from(threads)).length < 4) await Bun.sleep(20);
  const long = new Date(Date.now() - 40 * 86_400_000);
  await db.update(user).set({ createdAt: long });
  // The third one came back yesterday.
  for (const id of [tasks[0]!, tasks[1]!, own.id])
    await db.update(threads).set({ updatedAt: long }).where(eq(threads.id, id));
  expect(await forgetVisitors(db)).toBe(2);
  expect((await db.select({ id: threads.id }).from(threads)).map((t) => t.id).toSorted()).toEqual(
    [tasks[2]!, own.id].toSorted(),
  );
  expect(await forgetVisitors(db)).toBe(0);
  // What they cost stays, without them.
  const books = await db.select().from(usage);
  expect(books.filter((row) => row.labels?.caller === "visitors")).toHaveLength(3);
  expect(books.filter((row) => row.userId === null)).toHaveLength(2);
});
