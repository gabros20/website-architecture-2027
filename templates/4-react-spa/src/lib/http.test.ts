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
  answers('{"code":"tool_taken","error":"Already lent out"}', 409);
  const error = await http(z.null(), "/loans", { method: "POST", body: {} }).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(HttpError);
  expect(error).toMatchObject({ status: 409, code: "tool_taken", message: "Already lent out" });
});

test("survives an answer that is not JSON", async () => {
  answers("<html>Bad gateway</html>", 502);
  expect(await http(z.null(), "/loans").catch((e: unknown) => e)).toMatchObject({ status: 502 });
});

test("says when there was no answer at all", async () => {
  fetching.mockRejectedValue(new TypeError("Failed to fetch"));
  expect(await http(z.null(), "/loans").catch((e: unknown) => e)).toMatchObject({ status: 0, code: "offline" });
});
