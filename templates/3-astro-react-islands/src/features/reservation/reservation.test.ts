import { expect, test } from "bun:test";
import { problems } from "./reservation.ts";

const today = "2027-01-10";
const good = { tool: "platen-press", name: "Ada", email: "ada@example.com", from: "2027-01-10" };

test("a complete reservation has no problems, also for today", () => {
  expect(problems(good, today)).toEqual({});
});

test.each([
  [{ name: " " }, "name"],
  [{ email: "ada@" }, "email"],
  [{ from: "" }, "from"],
  [{ from: "2027-01-09" }, "from"],
])("%p is reported under its own field", (change, field) => {
  expect(Object.keys(problems({ ...good, ...change }, today))).toEqual([field]);
});

test("a missing day and a past day are told apart", () => {
  expect(problems({ ...good, from: "" }, today).from).toBe("noDay");
  expect(problems({ ...good, from: "2027-01-09" }, today).from).toBe("past");
});
