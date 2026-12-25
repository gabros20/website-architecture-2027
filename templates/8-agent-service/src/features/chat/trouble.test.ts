import { expect, test } from "bun:test";
import { APICallError } from "ai";
import { Empty, rest, Silent, troubleOf, waitBefore } from "./trouble.ts";

const api = (statusCode: number, message: string, responseHeaders: Record<string, string> = {}, responseBody = "") =>
  new APICallError({ message, url: "", requestBodyValues: {}, statusCode, responseHeaders, responseBody });

test("knows what helps after each kind of trouble", () => {
  for (const status of [408, 429, 500, 502, 503, 529]) expect(troubleOf(api(status, "Busy"))).toBe("again");
  expect(troubleOf(new TypeError("fetch failed"))).toBe("again");
  expect(troubleOf({ type: "overloaded_error" })).toBe("again");
  expect(troubleOf(api(429, "Quota", {}, '{"code":"insufficient_quota"}'))).toBe("down");
  for (const status of [401, 402, 403, 404]) expect(troubleOf(api(status, "No"))).toBe("down");
  expect(troubleOf(api(400, "Your credit balance is too low"))).toBe("down");
  expect(troubleOf(api(400, "Invalid request"))).toBe("refused");
});

test("knows a request that is too long, however a provider says it", () => {
  for (const said of [
    "prompt is too long: 210000 tokens > 200000 maximum",
    "This model's maximum context length is 128000 tokens",
    "Your input exceeds the context window of this model",
    "the request exceeds the available context size (8192 tokens)",
    "input length and `max_tokens` exceed context limit",
  ])
    expect(troubleOf(api(400, said))).toBe("tooLong");
  expect(troubleOf(api(413, "Bad Request", {}, "Request too large"))).toBe("tooLong");
  // Too many of them in a minute, not in this request.
  expect(troubleOf(api(429, "Request too large: tokens per minute"))).toBe("again");
});

test("waits as long as the provider says, and otherwise longer each time", () => {
  expect(waitBefore(api(429, "", { "retry-after": "7" }), 0, 5)).toBe(7);
  expect(waitBefore(api(429, "", { "retry-after-ms": "250" }), 0, 5)).toBe(0.25);
  const date = new Date(Date.now() + 20_000).toUTCString();
  expect(waitBefore(api(503, "", { "retry-after": date }), 0, 5)).toBeWithin(15, 21);
  // Nobody waits an hour for a model.
  expect(waitBefore(api(429, "", { "retry-after": "3600" }), 0, 5)).toBeUndefined();
  for (const [tries, from, to] of [
    [0, 1.5, 2.5],
    [3, 12, 20],
  ] as const)
    expect(waitBefore(new Error("broke"), tries, 5)).toBeWithin(from, to + 0.01);
  expect(waitBefore(new Error("broke"), 5, 5)).toBeUndefined();
  expect(waitBefore(new Silent(), 0, 5)).toBeNumber();
  expect(waitBefore(new Silent(), 1, 5)).toBeUndefined();
  // Nobody was busy, and every try costs money.
  expect([0, 2, 3].map((tries) => waitBefore(new Empty(), tries, 5))).toEqual([0, 0, undefined]);
});

test("a rest ends early when there is no reason for it any more", async () => {
  const start = Date.now();
  await rest(30, () => Date.now() - start < 100);
  expect(Date.now() - start).toBeLessThan(1_000);
});
