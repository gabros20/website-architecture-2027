import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import * as settings from "../../server/env.server.ts";
import { models } from "../../server/models.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { ask } from "../chat/store.server.ts";
import { answerClock } from "./start.server.ts";

const secret = "a-secret-of-the-clock-for-tests-only";
const own = { ...settings.env(), CRON_SECRET: secret, SITE_URL: "https://site.example" };
/** Whom this function called. Other tests share this process, so everything goes back afterwards. */
const calls: string[] = [];
let undo = () => {};
beforeEach(() => {
  calls.splice(0);
  const real = globalThis.fetch;
  const [asked, sent] = [spyOn(settings, "env").mockReturnValue(own), spyOn(globalThis, "fetch")];
  sent.mockImplementation(((input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith(own.SITE_URL)) return real(input, init);
    calls.push(url.slice(own.SITE_URL.length));
    return Promise.resolve(Response.json({}));
  }) as typeof fetch);
  process.env.VERCEL = "1";
  undo = () => {
    delete process.env.VERCEL;
    asked.mockRestore();
    sent.mockRestore();
  };
});
afterEach(() => undo());

async function clock(db: Awaited<ReturnType<typeof openPglite>>) {
  const working: Promise<unknown>[] = [];
  const headers = { authorization: `Bearer ${secret}` };
  const request = Object.assign(new Request(`${own.SITE_URL}/api/runs`, { headers }), {
    waitUntil: (work: Promise<unknown>) => working.push(work),
  });
  const said: unknown = await (await answerClock(request, () => Promise.resolve(db), secret)).json();
  await Promise.all(working);
  return said as { working: number };
}

test("on Vercel a clock with nothing to do calls nobody", async () => {
  expect(await clock(await openPglite("memory"))).toEqual({ working: 0 });
  expect(calls).toEqual([]);
});

test("on Vercel the next function is called once, for what this one can't take", async () => {
  const db = await openPglite("memory");
  const wait = async (id: string) => {
    await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
    const [threadId, text, model] = [crypto.randomUUID(), "How much ink is left?", models()[0]!.id];
    await ask(db, id, { id: crypto.randomUUID(), threadId, text, model, instructions: "Be brief." });
  };
  for (let i = 0; i < 3; i++) await wait(`first-${i}`);
  expect(await clock(db)).toEqual({ working: 3 });
  expect(calls).toEqual([]);
  for (let i = 0; i < 7; i++) await wait(`second-${i}`);
  expect(await clock(db)).toEqual({ working: 5 });
  expect(calls).toEqual(["/api/runs"]);
});
