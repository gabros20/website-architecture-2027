import { afterAll, expect, setSystemTime, test } from "bun:test";
import { getAuth } from "./auth.server.ts";
import { getDb } from "./db.server.ts";

afterAll(() => {
  setSystemTime();
});

test("after a quiet spell the server and the login use new connections", async () => {
  // Nothing is sent: the driver connects with the first query.
  process.env.DATABASE_URL = "postgres://nobody@localhost:1/none";
  setSystemTime(new Date("2027-01-04T10:00:00Z"));
  const [db, auth] = [await getDb(), await getAuth()];
  setSystemTime(new Date("2027-01-04T10:00:20Z"));
  expect(await getDb()).toBe(db);
  expect(await getAuth()).toBe(auth);
  setSystemTime(new Date("2027-01-04T10:05:00Z"));
  expect(await getDb()).not.toBe(db);
  expect(await getAuth()).not.toBe(auth);
});
