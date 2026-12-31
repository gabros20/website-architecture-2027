import { expect, test } from "bun:test";
import { z } from "../../lib/zod.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted } from "../../server/scripted.server.ts";
import { onlyPeople } from "../account/people.ts";
import type { Model } from "../chat/model.ts";
import { ask } from "../chat/store.server.ts";
import { tool } from "../chat/tool.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { work } from "./work.server.ts";

test("a step stays light: few queries, and the conversation is read once", async () => {
  const said: string[] = [];
  const db = await openPglite("memory", { logQuery: (query) => void said.push(query) });
  await onlyPeople(db, "ada");

  const STEPS = 10;
  let calls = 0;
  const model = scripted(() =>
    calls++ < STEPS ? { use: [{ name: "price", input: { sheets: calls } }] } : { say: "36 euros." },
  );
  const price = tool({
    about: "Looks up the price",
    risk: "read",
    gives: [],
    input: z.object({ sheets: z.number() }),
    run: () => Promise.resolve("36 euros"),
  });
  const got = await ask(db, "ada", {
    threadId: crypto.randomUUID(),
    id: crypto.randomUUID(),
    text: "What does paper cost?",
    model: "scripted",
    instructions: "Be brief.",
    zone: "UTC",
  });
  if (typeof got === "string") throw new Error(got);
  const free = { input: 0, cached: 0, written: 0, output: 0 };
  const limits = ["day", "week", "all"].map((key) => ({ key, most: DOLLAR, hours: 1 }));
  const setup = {
    model: { id: "scripted", name: "Script", model, price: free, output: 100, window: 1_000_000 } satisfies Model,
    tools: { price },
    limits,
  };

  said.length = 0;
  expect(await work(db, got.run.id, () => setup)).toBe("done");
  const reads = said.filter((query) => /^select .* from "entries"/.test(query));
  // One for each call of the model.
  expect(reads).toHaveLength(STEPS + 1);
  // It was 45 before. Every query here is a trip to the database, and a server far from it feels them all.
  expect(Math.round(said.length / STEPS)).toBeLessThanOrEqual(32);
});
