import { expect, test } from "bun:test";
import { machines } from "./machines.ts";

test("an id that is there twice stops the build", () => {
  const press = { id: "platen-press", day: 32 };
  expect(machines(JSON.stringify([press]))).toMatchObject([{ day: 32, hu: { name: "Tégelysajtó" } }]);
  expect(() => machines(JSON.stringify([press, { ...press, day: 1 }]))).toThrow('"platen-press"');
});
