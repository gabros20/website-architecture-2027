import { expect, test } from "bun:test";
import { refusal } from "./mail.server.ts";

const no = (body: string, status = 403) => refusal(new Response(body, { status }));

test("a refusal says why, and never to whom", async () => {
  const said = { statusCode: 403, name: "validation_error", message: "You can't send to ada@example.com" };
  expect(await no(JSON.stringify(said))).toBe("The mail service answered 403 (validation_error)");
  // Another service, or something in between, answers in its own way.
  for (const body of ["", "null", "<h1>Bad gateway</h1>", '{"name":"ada@example.com"}', '{"name":7}'])
    expect(await no(body, 502)).toBe("The mail service answered 502");
});
