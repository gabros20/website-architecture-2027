import { afterEach, expect, spyOn, test } from "bun:test";
import { z } from "./zod.ts";
import { http, HttpError } from "./http.ts";

const fetching = spyOn(globalThis, "fetch");
afterEach(() => fetching.mockReset());
const answers = (body: string, status = 200) => fetching.mockResolvedValue(new Response(body, { status }));

test("returns data that fits the schema", async () => {
  answers('{"name":"Ada"}');
  expect(await http(z.object({ name: z.string() }), "/session")).toEqual({ name: "Ada" });
});

test("refuses data that does not fit", async () => {
  answers('{"name":7}');
  await expect(http(z.object({ name: z.string() }), "/session")).rejects.toThrow();
});

test("passes on what the API said went wrong", async () => {
  answers('{"code":"taken","error":"Somebody was faster"}', 409);
  const error = await http(z.null(), "/things", { method: "POST", body: {} }).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(HttpError);
  expect(error).toMatchObject({ status: 409, code: "taken", message: "Somebody was faster" });
});

test("survives an answer that is not JSON", async () => {
  answers("<html>Bad gateway</html>", 502);
  expect(await http(z.null(), "/things").catch((e: unknown) => e)).toMatchObject({ status: 502 });
});

test("says when there was no answer at all", async () => {
  fetching.mockRejectedValue(new TypeError("Failed to fetch"));
  expect(await http(z.null(), "/things").catch((e: unknown) => e)).toMatchObject({ status: 0, code: "offline" });
});

test("sends a file as it is, and lets the browser name its type", async () => {
  answers("{}");
  const body = new FormData();
  body.append("photo", new File(["x"], "me.png", { type: "image/png" }));
  await http(z.unknown(), "/photos", { method: "POST", body });
  const sent = fetching.mock.calls[0]![1]!;
  expect(sent.body).toBe(body);
  expect(new Headers(sent.headers).get("content-type")).toBeNull();
});

test("stops when the page no longer needs the answer, and does not call that a lost connection", async () => {
  fetching.mockImplementation(
    ((_url: string, init: RequestInit) =>
      new Promise((_done, fail) => {
        init.signal!.addEventListener("abort", () => fail(init.signal!.reason as Error));
      })) as typeof fetch,
  );
  const page = new AbortController();
  const answer = http(z.unknown(), "/things", { signal: page.signal }).catch((e: unknown) => e);
  page.abort();
  const error = await answer;
  expect(error).not.toBeInstanceOf(HttpError);
  expect(error).toMatchObject({ name: "AbortError" });
});

test("a connection that breaks in the middle of an answer is a lost connection, not a wrong answer", async () => {
  const half = new ReadableStream({
    pull(controller) {
      controller.error(new TypeError("network error"));
    },
  });
  fetching.mockResolvedValue(new Response(half));
  expect(await http(z.object({}), "/things").catch((e: unknown) => e)).toMatchObject({ status: 0, code: "offline" });
});

test("an answer without a body is null", async () => {
  fetching.mockResolvedValue(new Response(null, { status: 204 }));
  expect(await http(z.null(), "/things/1", { method: "DELETE" })).toBeNull();
});

test("says which field the API refused, by code", async () => {
  answers('{"code":"invalid","fields":{"email":"taken","age":7}}', 422);
  const error = await http(z.null(), "/people", { method: "POST", body: {} }).catch((e: unknown) => e);
  expect(error).toMatchObject({ status: 422, code: "invalid", fields: { email: "taken" } });
});
