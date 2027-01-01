import { expect, test } from "bun:test";
import { hostBeside } from "./host.ts";

test("a link says where it leads, unless its words are that address", () => {
  const url = new URL("https://www.evil.example/pay");
  for (const words of ["evil.example", "https://evil.example/pay", "www.Evil.example?x=1"])
    expect(hostBeside(words, url)).toBe("");
  for (const words of ["Your bank", "bank.example/evil.example", "evil.example.bank.example", "not evil.example"])
    expect(hostBeside(words, url)).toBe("evil.example");
  expect(hostBeside("mail", new URL("mailto:ada@site.example"))).toBe("");
});
