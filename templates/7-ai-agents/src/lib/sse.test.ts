import { expect, test } from "bun:test";
import { channel, readEvents, sendEvents } from "./sse.ts";

test("a long silence does not break the connection", async () => {
  const parts = channel<string>();
  // The default of Bun: ten quiet seconds, and the connection is closed.
  const server = Bun.serve({ port: 0, fetch: () => sendEvents(parts) });
  try {
    const heard: string[] = [];
    parts.push("one");
    setTimeout(() => {
      parts.push("two");
      parts.close();
    }, 12_000);
    for await (const part of readEvents<string>(await fetch(server.url))) heard.push(part);
    expect(heard).toEqual(["one", "two"]);
  } finally {
    await server.stop(true);
  }
});
