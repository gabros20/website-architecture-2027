import { expect, test } from "bun:test";
import { addDays, daysOf, NewReservation, today } from "./reservation.ts";

test("a loan covers each of its days, across a month and a leap day", () => {
  expect(daysOf("2027-02-27", 3)).toEqual(["2027-02-27", "2027-02-28", "2027-03-01"]);
  expect(daysOf("2028-02-28", 2)).toEqual(["2028-02-28", "2028-02-29"]);
});

test.each([
  [{ from: addDays(today(), -1) }, "That day has passed. Pick today or later."],
  [{ from: addDays(today(), 400) }, "At most a year ahead."],
  [{ days: "15" }, "14 days at most."],
])("%p is refused with a reason", (change, reason) => {
  const result = NewReservation.safeParse({ toolId: "saw", from: today(), days: "2", ...change });
  expect(result.error?.issues[0]?.message).toBe(reason);
});
