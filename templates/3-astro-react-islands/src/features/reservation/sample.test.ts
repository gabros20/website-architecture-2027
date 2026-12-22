// A build without a backend. Its own file, because the setting is read once, when the module loads.
import { expect, test } from "bun:test";

test("with sample data nothing leaves the browser, and the form knows it", async () => {
  process.env.PUBLIC_SAMPLE_DATA = "true";
  let calls = 0;
  const server = Bun.serve({ port: 0, fetch: () => (calls++, new Response()) });
  const { send, usesSampleData } = await import("./reservation.ts");
  const sent = await send(server.url.href, {
    tool: "platen-press",
    name: "Ada",
    email: "ada@example.com",
    from: "2099-01-10",
  });
  await server.stop(true);
  expect({ usesSampleData, sent, calls }).toEqual({ usesSampleData: true, sent: true, calls: 0 });
});
