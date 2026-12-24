import { costOf, type Price } from "../usage/cost.ts";

/** The models of `server/models.server.ts` without their keys, so the start page can show prices. A test compares them. */
export const prices: { id: string; name: string; price: Price }[] = [
  { id: "claude-sonnet-5-6", name: "Claude Sonnet 5.6", price: { input: 2, cached: 0.1, written: 2.5, output: 10 } },
  { id: "claude-opus-5-6", name: "Claude Opus 5.6", price: { input: 4, cached: 0.2, written: 5, output: 20 } },
  {
    id: "gpt-6.2-sol",
    name: "GPT-6.2 Sol",
    price: {
      input: 2,
      cached: 0.1,
      written: 2.5,
      output: 10,
      long: { over: 272_000, input: 4, cached: 0.2, written: 5, output: 15 },
    },
  },
  {
    id: "openrouter:z-ai/glm-5.4",
    name: "GLM 5.4",
    price: { input: 1.4, cached: 0.26, written: 1.75, output: 4.4 },
  },
];

/** What the page counts with, in tokens. */
export const sizes = { start: 1_000, question: 100, search: 60, found: 5_000, answer: 400 };
/** After this many questions with files the template would begin to shorten the conversation. */
export const MOST = 30;

/** What the calls of one conversation send and get. A model reads everything from the beginning, for every call. */
export function callsOf(questions: number, files: boolean) {
  const calls: { input: number; output: number }[] = [];
  let length = sizes.start;
  for (let i = 0; i < questions; i++) {
    length += sizes.question;
    if (files) {
      calls.push({ input: length, output: sizes.search });
      length += sizes.search + sizes.found;
    }
    calls.push({ input: length, output: sizes.answer });
    length += sizes.answer;
  }
  return calls;
}

/** The cost of a conversation, in billionths of a dollar. `same`: every request begins with the whole one before it. */
export function costOfTalk(price: Price, questions: number, files: boolean, same: boolean) {
  let before = 0;
  let sum = 0;
  for (const { input, output } of callsOf(questions, files)) {
    const tokens = same
      ? { fresh: 0, cached: before, written: input - before, output }
      : { fresh: input, cached: 0, written: 0, output };
    sum += costOf(tokens, price);
    before = input;
  }
  return sum;
}
