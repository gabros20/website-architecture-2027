import { beforeAll, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { csvAnswer } from "../lists/csv.ts";
import { createProject, exportProjects, projectsOf, renameProject } from "./projects.server.ts";
import { createTeam } from "./store.server.ts";

let db: Db;
let [print, foto] = ["", ""];

beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values([
    { id: "ada", name: "Ada", email: "ada@example.com" },
    { id: "eve", name: "Eve", email: "eve@example.com" },
  ]);
  print = (await createTeam(db, "ada", "Print")).id;
  foto = (await createTeam(db, "ada", "Photo")).id;
  for (const name of ["Poster", "Card", "100% wool"]) {
    await createProject(db, "ada", print, name);
    // Two of the same millisecond have no order of their own.
    await Bun.sleep(2);
  }
  await createProject(db, "ada", foto, "Portrait");
});

const names = async (...all: Parameters<typeof projectsOf>) => (await projectsOf(...all)).rows.map((row) => row.name);

test("a list shows one team, newest first, page by page", async () => {
  expect(await names(db, "ada", print)).toEqual(["100% wool", "Card", "Poster"]);
  expect(await names(db, "ada", foto)).toEqual(["Portrait"]);
  const first = await projectsOf(db, "ada", print, {}, 2);
  expect(await names(db, "ada", print, { after: first.next! }, 2)).toEqual(["Poster"]);
  expect(await names(db, "ada", print, { q: "%" })).toEqual(["100% wool"]);
});

test("a position from one team opens nothing of another", async () => {
  const { next } = await projectsOf(db, "ada", foto, {}, 0).then(() => projectsOf(db, "ada", print, {}, 1));
  expect(await names(db, "eve", print, { after: next! })).toEqual([]);
  expect((await names(db, "ada", foto, { after: next! })).every((name) => name === "Portrait")).toBe(true);
});

test("somebody outside the team sees nothing and exports nothing", async () => {
  expect(await projectsOf(db, "eve", print)).toEqual({ rows: [], next: null });
  const lines = async (who: string) =>
    (await csvAnswer("projects", exportProjects(db, who, print)).text()).trimEnd().split("\r\n").length;
  expect([await lines("ada"), await lines("eve")]).toEqual([4, 1]);
});

test("whoever changes what somebody else has just changed is told, and writes over nothing", async () => {
  const { id, version } = (await createProject(db, "ada", foto, "Wedding"))!;
  const seen = { teamId: foto, id, version };
  expect(await renameProject(db, "ada", seen, "Wedding of Ada")).toBe(true);
  await expect(renameProject(db, "ada", seen, "Wedding, June")).rejects.toThrow("changed");
  const now = (await projectsOf(db, "ada", foto)).rows.find((row) => row.id === id)!;
  expect(now).toMatchObject({ name: "Wedding of Ada", version: version + 1 });
  expect(await renameProject(db, "ada", { ...seen, version: now.version }, "Wedding, June")).toBe(true);
  // Somebody outside doesn't even hear that it exists.
  expect(await renameProject(db, "eve", seen, "Mine now")).toBe(false);
});
