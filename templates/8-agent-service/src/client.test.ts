import { expect, test } from "bun:test";
import { connect } from "./client.ts";

const event = (n: number, part: object) => `data: ${JSON.stringify({ n, turn: "1", parts: [part] })}\n\n`;

test("a stream that went silent is opened again, from the event that came last", async () => {
  const asked: string[] = [];
  const server = Bun.serve({
    port: 0,
    fetch(request) {
      const { pathname, search } = new URL(request.url);
      if (!pathname.endsWith("/events")) return Response.json({ state: "done" });
      asked.push(search);
      const first = asked.length === 1;
      return new Response(
        new ReadableStream({
          start(out) {
            out.enqueue(first ? event(7, { type: "text", text: "Hel" }) : event(8, { type: "end", status: "done" }));
            // The first one never ends: that is how a connection looks when the network is gone.
            if (!first) out.close();
          },
        }),
      );
    },
  });
  const numbers: number[] = [];
  for await (const { n } of connect(server.url.origin, "key", { silence: 0.2 }).events("1")) numbers.push(n);
  expect(numbers).toEqual([7, 8]);
  expect(asked).toEqual(["?after=0", "?after=7"]);
  await server.stop(true);
});
