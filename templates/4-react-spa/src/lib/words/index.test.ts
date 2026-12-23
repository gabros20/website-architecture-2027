import { expect, spyOn, test } from "bun:test";
import { day, euros } from "./index.ts";

test("a long table does not make a new formatter for every row", () => {
  const making = [spyOn(Intl, "DateTimeFormat"), spyOn(Intl, "NumberFormat")];
  const cells = Array.from({ length: 1000 }, () => `${day("2027-03-01")} ${euros(24)}`);
  expect(new Set(cells)).toEqual(new Set(["1 Mar 2027 €24"]));
  expect(making.flatMap((made) => made.mock.calls)).toEqual([]);
  for (const made of making) made.mockRestore();
});
