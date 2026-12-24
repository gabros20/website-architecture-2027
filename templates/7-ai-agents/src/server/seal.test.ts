import { expect, test } from "bun:test";
import { seal, unseal } from "./seal.server.ts";

test("opens only what it sealed, and only for the same owner", () => {
  const sealed = seal({ token: "smørbrød" }, "ada:1");
  expect(sealed).not.toContain("token");
  expect(unseal(sealed, "ada:1")).toEqual({ token: "smørbrød" });
  expect(seal({ token: "smørbrød" }, "ada:1")).not.toBe(sealed);
  const bytes = Buffer.from(sealed, "base64");
  bytes[bytes.length - 1]! ^= 1;
  for (const [text, owner] of [
    [sealed, "bob:1"],
    [bytes.toString("base64"), "ada:1"],
    [sealed.slice(0, 20), "ada:1"],
    ["", "ada:1"],
  ] as const)
    expect(unseal(text, owner)).toBeUndefined();
});
