import { beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { count, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import type { Embedder } from "../../server/embed.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { limitsOf } from "../usage/limits.ts";
import { usage, windows } from "../usage/tables.server.ts";
import { readMeanings } from "./meaning.server.ts";
import { addFile, listFiles, namesOf, readFrom, removeFile, search } from "./store.server.ts";
import { files, passages } from "./tables.server.ts";
import { fileTools } from "./tools.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(user);
  await db.delete(usage);
  await db.delete(windows);
  for (const id of ["ada", "bob"]) await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
});

async function put(userId: string, name: string, ...pages: string[]) {
  const id = crypto.randomUUID();
  await addFile(db, userId, { id, name, pages });
  return id;
}
const found = async (userId: string, question: string, embedder?: Embedder) =>
  (await search(db, userId, question, embedder)).map((r) => r.text);
const asker = (userId: string) => ({ db, userId, key: "1", threadId: "", signal: new AbortController().signal });

test("nobody finds, reads, names or deletes the file of somebody else", async () => {
  const mine = await put("ada", "plan.txt", "The secret launch is in May.");
  await put("bob", "notes.txt", "Nothing about a launch here.");
  expect(await found("bob", "secret launch May")).toEqual(["Nothing about a launch here."]);
  expect(await readFrom(db, "bob", mine, 0, 10)).toBeUndefined();
  expect(await namesOf(db, "bob", [mine])).toEqual([]);
  await removeFile(db, "bob", mine);
  expect(await listFiles(db, "ada")).toHaveLength(1);
  const read = await fileTools.read_file!.run({ file: mine }, asker("bob"));
  expect(JSON.stringify(read)).not.toContain("May");
  expect(await found("ada", "secret launch")).toEqual(["The secret launch is in May."]);
});

test("words are found in other forms, with and without accents", async () => {
  await put("ada", "a.md", "# House\n\nThe façades are painted on Saturdays.");
  await put("ada", "b.md", "# Prices\n\nPrinting a booklet costs 12 euros.");
  expect(await found("ada", "a facade on Saturday")).toEqual(["The façades are painted on Saturdays."]);
  expect(await found("ada", "what is the cost of booklets")).toEqual(["Printing a booklet costs 12 euros."]);
});

// hungarian:start
test("Hungarian words are found in other forms, with and without accents", async () => {
  await put("ada", "a.md", "# Nyitvatartás\n\nA könyvtárakban szombaton is nyomtathatsz.");
  await put("ada", "b.md", "# Prices\n\nPrinting a booklet costs 12 euros.");
  for (const question of ["Mikor van nyitva a könyvtár?", "konyvtarakban", "nyitvatartas"])
    expect(await found("ada", question)).toEqual(["A könyvtárakban szombaton is nyomtathatsz."]);
});
// hungarian:end

test("a question of fillers or signs finds nothing and breaks nothing", async () => {
  await put("ada", "a.txt", "The path is C:\\temp and it's called O'Neil & co | (draft).");
  for (const odd of ["the", "hogy a", "", "&|!()", "''", "\\", ":*", "' | 'x"])
    expect(await found("ada", odd)).toEqual([]);
  expect(await found("ada", "o'neil")).toHaveLength(1);
  expect(await found("ada", "c:\\temp & (draft) 'path'")).toHaveLength(1);
});

/** Stands for a model: texts about the same thing point the same way, whatever words they use. */
const about = (text: string) => (/car|automobile/i.test(text) ? 0 : /boat|ship/i.test(text) ? 1 : 2);
const meanings = (id = "fake", calls: string[][] = []): Embedder => ({
  id,
  price: 0.02,
  embed(texts) {
    calls.push(texts);
    const made = texts.map((text) => Array.from({ length: 1024 }, (_, i) => (i === about(text) ? 1 : 0.001)));
    return Promise.resolve({ meanings: made, tokens: 10 * texts.length });
  },
});

test("a meaning is found without a shared word, and it is paid for", async () => {
  await put("ada", "a.txt", "Every automobile needs oil.");
  await put("ada", "b.txt", "A ship needs water.");
  const model = meanings();
  await readMeanings(db, "ada", model);
  expect((await found("ada", "car", model))[0]).toBe("Every automobile needs oil.");
  expect((await found("ada", "boat", model))[0]).toBe("A ship needs water.");
  const rows = await db.select().from(usage).where(eq(usage.userId, "ada"));
  expect(rows.map((r) => [r.model, r.fresh, r.cost])).toEqual([
    ["fake", 20, 400],
    ["fake", 10, 200],
    ["fake", 10, 200],
  ]);
  expect((await db.select().from(windows)).map((w) => [w.held, w.used])).toEqual(
    (await limitsOf(db, "ada")).map(() => [0, 800]),
  );
});

test("another model reads everything again, and only what is missing", async () => {
  await put("ada", "a.txt", "# A\n\nCar.\n\n# B\n\nBoat.");
  const calls: string[][] = [];
  await readMeanings(db, "ada", meanings("one", calls));
  await readMeanings(db, "ada", meanings("one", calls));
  expect(calls).toEqual([["a.txt > A\nCar.", "a.txt > B\nBoat."]]);
  await readMeanings(db, "ada", meanings("two", calls));
  expect(calls).toHaveLength(2);
  expect(await db.select({ by: passages.readBy }).from(passages)).toEqual([{ by: "two" }, { by: "two" }]);
});

test("without a budget, or when the model is down, words still find it", async () => {
  await put("ada", "a.txt", "Every automobile needs oil.");
  const calls: string[][] = [];
  const log = spyOn(console, "error").mockImplementation(() => {});
  const down = { ...meanings(), embed: () => Promise.reject(new Error("down")) };
  expect(await found("ada", "oil", down)).toHaveLength(1);
  log.mockRestore();
  expect((await db.select().from(windows)).every((w) => w.held === 0 && w.used === 0)).toBe(true);
  for (const { key, most } of await limitsOf(db, "ada"))
    await db.update(windows).set({ used: most }).where(eq(windows.key, key));
  expect(await found("ada", "oil", meanings("fake", calls))).toHaveLength(1);
  expect(calls).toEqual([]);
});

test("the same file sent twice is there once, and signs Postgres refuses are gone", async () => {
  const file = {
    id: crypto.randomUUID(),
    name: "a\u0000\n  b.txt",
    pages: ["One\u0000 two\ud800 three\tfour\r\nfive"],
  };
  await addFile(db, "ada", file);
  await addFile(db, "ada", file);
  expect(await listFiles(db, "ada")).toMatchObject([{ name: "a b.txt", pages: 1 }]);
  expect(await found("ada", "two")).toEqual(["One two� three\tfour\nfive"]);
});

test("there is a limit to what one person keeps, and a file without text is refused", async () => {
  await expect(put("ada", "a.txt", " ")).rejects.toThrow("fileEmpty");
  await put("ada", "big.txt", "Fits.");
  await db.update(files).set({ letters: 19_999_995 });
  await put("ada", "small.txt", "Five.");
  await expect(put("ada", "more.txt", "No.")).rejects.toThrow("filesFull");
  // One that has its place already, sent again because the first answer got lost, is no second one.
  const there = (await listFiles(db, "ada")).find(({ name }) => name === "small.txt")!;
  await addFile(db, "ada", { id: there.id, name: "small.txt", pages: ["Five."] });
  await put("bob", "a.txt", "Bob has room.");
});

test("deleting a file deletes its passages", async () => {
  await removeFile(db, "ada", await put("ada", "a.txt", "Gone soon."));
  expect(await db.select({ n: count() }).from(passages)).toEqual([{ n: 0 }]);
  expect(await db.select({ n: count() }).from(files)).toEqual([{ n: 0 }]);
});

test("a long file is read in turns, and nothing is left out", async () => {
  const text = Array.from({ length: 900 }, (_, i) => `Line "${i}" of a long file\\path.`).join("\n\n");
  const file = await put("ada", "long.txt", text);
  const all: string[] = [];
  let [from, turns]: [number | undefined, number] = [0, 0];
  while (from !== undefined) {
    const got = (await fileTools.read_file!.run({ file, from }, asker("ada"))) as {
      sources: { text: string }[];
      next?: number;
    };
    expect(JSON.stringify(got).length).toBeLessThan(20_000);
    all.push(...got.sources.map((s) => s.text));
    from = got.next;
    turns++;
  }
  expect(turns).toBeGreaterThan(1);
  expect(all.join("\n\n")).toBe(text);
});
