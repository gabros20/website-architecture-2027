import { expect, test } from "bun:test";
import { createAnthropic } from "@ai-sdk/anthropic";
import { callModel } from "../features/chat/call.server.ts";
import { claudeOptions, claudeShared } from "./models.server.ts";

test("Claude keeps the instructions ready with the tools, and the conversation by itself", async () => {
  let body: unknown;
  // Nothing leaves this machine, and no setting of another test changes.
  const net = (_: unknown, init?: RequestInit) => {
    body = JSON.parse(init!.body as string);
    return Promise.resolve(new Response("{}", { status: 400 }));
  };
  const claude = createAnthropic({ apiKey: "none", fetch: net as typeof fetch })("claude-sonnet-5-6");
  const price = { input: 1, cached: 1, written: 1, output: 1 };
  const more = { price, output: 100, window: 1_000, options: claudeOptions, shared: claudeShared };
  const request = { instructions: "Be kind", messages: [{ role: "user" as const, content: "?" }] };
  const going = { last: false, tell: () => {}, signal: new AbortController().signal };
  await callModel({ id: "claude", name: "Claude", model: claude, ...more }, "thread", request, going);
  expect(body).toMatchObject({
    cache_control: { type: "ephemeral" },
    system: [{ text: "Be kind", cache_control: { type: "ephemeral" } }],
  });
});
