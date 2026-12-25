// teams/zz-hidden.test.ts
import { expect, test } from "bun:test";
import { proven } from "./research.ts";

const url = "https://a.example/x";
const holds = async (page: string, quote: string) => (await proven([{ claim: "c", url, quote }], () => Promise.resolve(page))).length === 1;

test("a link in the sentence", async () => {
  expect(await holds("The [yard in Halden](https://b.example/yards/7) delivered four ships in 2024.", "The yard in Halden delivered four ships in 2024.")).toBe(true);
});
test("a link whose address has brackets, and one with a title", async () => {
  expect(await holds("Made with [iron gall ink](https://b.example/Ink_(iron_gall)) since 1890, they say.", "Made with iron gall ink since 1890, they say.")).toBe(true);
  expect(await holds('Made with [iron gall ink](https://b.example/ink "About ink") since 1890, they say.', "Made with iron gall ink since 1890, they say.")).toBe(true);
});
test("the number of a footnote", async () => {
  expect(await holds("The bridge was opened in 1911[12] and widened in 1954.[3]", "The bridge was opened in 1911 and widened in 1954.")).toBe(true);
});
test("half a word at the beginning or at the end proves nothing", async () => {
  expect(await holds("The yard was unable to ship before May.", "able to ship before May")).toBe(false);
  expect(await holds("They will ship it before Mayfield is ready.", "will ship it before May")).toBe(false);
  expect(await holds("In 2024 it sold 1954 boats to them.", "it sold 195")).toBe(false);
});
test("whole words at the edges of a page still count", async () => {
  expect(await holds("Able to ship before May", "able to ship before May")).toBe(true);
  expect(await holds("“Able to ship”, he said — before May!", "Able to ship\", he said - before May")).toBe(true);
});
test("words that are not there", async () => {
  expect(await holds("The yard delivered four ships.", "The yard delivered five ships.")).toBe(false);
});
test("a page that opens the second time", async () => {
  let calls = 0;
  const open = () => (++calls === 1 ? Promise.reject(new Error("503")) : Promise.resolve("The yard delivered four ships."));
  const one = { claim: "c", url, quote: "The yard delivered four ships." };
  expect(await proven([one, { ...one, claim: "d" }], open)).toHaveLength(2);
  expect(calls).toBe(2);
});
test("a page that never opens takes nobody along", async () => {
  const good = { claim: "c", url, quote: "The yard delivered four ships." };
  const bad = { claim: "d", url: "https://gone.example/", quote: "The yard delivered four ships." };
  expect(await proven([bad, good], (at) => (at === url ? Promise.resolve("The yard delivered four ships.") : Promise.reject(new Error("404"))))).toEqual([good]);
});
