import { expect, test } from "bun:test";
import { LoanSearch, NewLoan, pick, stateOf, type Loan } from "./loans.ts";

const today = "2027-01-10";
const loan = (id: string, due: string, back: string | null = null): Loan => ({
  id,
  tool: id,
  toolName: id === "saw" ? "Track saw" : "Laser level",
  member: "Ada",
  out: "2027-01-01",
  due,
  back,
});
const loans = [loan("level", "2027-01-12"), loan("saw", "2027-01-08"), loan("old", "2027-01-02", "2027-01-02")];
const ids = (search: Partial<LoanSearch>) => pick(loans, LoanSearch.parse(search), today).map((l) => l.id);

test("a loan is late from the day after it was due", () => {
  expect(stateOf(loan("saw", "2027-01-10"), today)).toBe("out");
  expect(stateOf(loan("saw", "2027-01-09"), today)).toBe("late");
  expect(stateOf(loan("saw", "2027-01-09", "2027-01-10"), today)).toBe("back");
});

test("shows what is out, most urgent first", () => {
  expect(ids({})).toEqual(["saw", "level"]);
  expect(ids({ show: "late" })).toEqual(["saw"]);
  expect(ids({ show: "all" })).toEqual(["saw", "level", "old"]);
});

test("searches tool and member names", () => {
  expect(ids({ q: " TRACK " })).toEqual(["saw"]);
  expect(ids({ q: "ada" })).toEqual(["saw", "level"]);
});

test("a broken address falls back to the default view", () => {
  expect(LoanSearch.parse({ show: "nonsense", q: 7 })).toEqual({ show: "out", q: "" });
});

test("days come from a text field and stay between 1 and 30", () => {
  expect(NewLoan.parse({ tool: "saw", member: " Ada ", days: "3" })).toEqual({ tool: "saw", member: "Ada", days: 3 });
  expect(NewLoan.safeParse({ tool: "saw", member: "Ada", days: "31" }).success).toBe(false);
});
