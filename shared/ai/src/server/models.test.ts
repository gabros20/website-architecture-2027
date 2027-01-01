import { expect, spyOn, test } from "bun:test";
import { generateText } from "ai";
import type { Model } from "../features/chat/model.ts";
import { models, reader } from "./models.server.ts";

Object.assign(process.env, { ANTHROPIC_KEY: "", OPENAI_KEY: "", MODEL_URL: "", OPENROUTER_KEY: "not-a-real-key" });

/** What goes out to the provider. Nothing leaves this machine. */
async function sent({ model, options }: Model) {
  let body: unknown;
  const net = spyOn(globalThis, "fetch").mockImplementation(((_: unknown, init: RequestInit) => {
    body = JSON.parse(init.body as string);
    return Promise.resolve(new Response("{}", { status: 400 }));
  }) as unknown as typeof fetch);
  await generateText({ model, prompt: "?", maxRetries: 0, providerOptions: options?.("thread") }).catch(() => {});
  net.mockRestore();
  return body;
}

test("a host of OpenRouter that costs more than our price never gets a question", async () => {
  // Several hosts offer the same model, some for half as much again. The money is put aside at our price.
  for (const model of [...models(), reader()!]) {
    const { input, output } = model.price;
    expect(await sent(model)).toMatchObject({ provider: { max_price: { prompt: input, completion: output } } });
  }
});

test("a host of OpenRouter that keeps questions to train on them never gets one", async () => {
  for (const model of [...models(), reader()!])
    expect(await sent(model)).toMatchObject({ provider: { data_collection: "deny" } });
});
