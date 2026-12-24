import { expect, test } from "bun:test";
import { DOLLAR } from "../usage/cost.ts";
import { callsOf, costOfTalk, MOST, prices, sizes } from "./plan.ts";

test("the start page counts with the prices of the template", async () => {
  Object.assign(process.env, { ANTHROPIC_KEY: "a", OPENAI_KEY: "b", OPENROUTER_KEY: "c" });
  const { models } = await import("../../server/models.server.ts");
  expect(models().map(({ id, name, price }) => ({ id, name, price }))).toEqual(prices);
});

test("a conversation costs what its calls cost", () => {
  const { price } = prices[0]!;
  // One question, just talking: 1,100 tokens in, 400 out.
  expect(costOfTalk(price, 1, false, false) / DOLLAR).toBeCloseTo((1_100 * 2 + 400 * 10) / 1e6, 9);
  expect(costOfTalk(price, 1, false, true) / DOLLAR).toBeCloseTo((1_100 * 2.5 + 400 * 10) / 1e6, 9);
  // The second reads the first request again, and only the answer and the new question are new.
  const second = costOfTalk(price, 2, false, true) - costOfTalk(price, 1, false, true);
  expect(second / DOLLAR).toBeCloseTo((1_100 * 0.1 + 500 * 2.5 + 400 * 10) / 1e6, 9);
});

test("the longest conversation on the page still fits, so nothing would be shortened", async () => {
  const { models } = await import("../../server/models.server.ts");
  const last = callsOf(MOST, true).at(-1)!;
  for (const { window, output } of models()) expect(last.input).toBeLessThan(window - output);
  expect(sizes.found).toBeGreaterThan(0);
});
