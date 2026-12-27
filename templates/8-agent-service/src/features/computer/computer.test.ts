import { beforeEach, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { onVercel, type Box } from "../../server/sandbox.server.ts";
import { onlyPeople } from "../account/people.ts";
import { check, tool, type Asker } from "../chat/tool.server.ts";
import { z } from "../../lib/zod.ts";
import { computerTools, handsOn, onOneMachine, pictureOf } from "./computer.server.ts";
import { Hands } from "./step.ts";

let db: Db;
/** What the program at the screen was asked, and what it says. */
const asked: { path: string; hosts: string; body: unknown }[] = [];
let answer: () => Response;
const boxes = () =>
  ({
    desk(path: string, { hosts, body }: { hosts: string; body?: unknown }) {
      asked.push({ path, hosts, body });
      return Promise.resolve(answer());
    },
  }) as unknown as Box;
const told =
  (text: string, held = false) =>
  () =>
    Response.json({ text, held });
beforeEach(async () => {
  db = await openPglite("memory");
  await onlyPeople(db, "ada");
  asked.length = 0;
  answer = told("Window");
});
const asker = () => ({ db, threadId: "t", signal: AbortSignal.timeout(5_000) }) as Asker;
const tools = (hosts = "") => computerTools({ boxes, hosts: () => hosts });

test("the steps go over as they are, and only a computer with a way out is careful", async () => {
  const steps = [{ click: 3 }, { type: "Hi", into: [10, 20] }];
  expect(await tools().computer!.run({ steps }, asker())).toBe("Window");
  await tools("example.com").computer!.run({ steps }, asker());
  expect(asked.map(({ body }) => body)).toEqual([
    { steps, whole: false, careful: false },
    { steps, whole: false, careful: true },
  ]);
  expect(asked[1]!.hosts).toBe("example.com");
});

const problem = (step: object) => check(tools(), "computer", { steps: [step] }).problem;
test("a step that nobody knows, and a place outside the screen, are a mistake of the model", () => {
  expect(problem({ click: 3 })).toBeUndefined();
  for (const step of [{ click: [1280, 5] }, { hover: 3 }, { click: 3, type: "x" }, { click: 0 }, { scroll: 500 }])
    expect(problem(step)).toStartWith("Wrong input");
  // Only `press` may say that somebody agreed.
  expect(problem({ click: 3, says: "Buy" })).toStartWith("Wrong input");
});

test("while a person is at it, the agent hears that and nothing else", async () => {
  answer = told("Done: clicked. A person took over.", true);
  // Awaited here, because the check needs the whole sentence.
  await expect(tools().computer!.run({ steps: [{ click: 1 }] }, asker())).rejects.toThrow(
    "A person took over. A person is at the computer right now",
  );
});

test("an answer without an end isn't read to its end", async () => {
  let sent = 0;
  answer = () =>
    new Response(new ReadableStream({ pull: (to) => (sent++, to.enqueue(new Uint8Array(1024 ** 2).fill(32))) }));
  await expect(tools().computer!.run({ steps: [] }, asker())).rejects.toThrow("too long");
  expect(sent).toBeLessThan(10);
});

test("elsewhere than on a runner of your own there is no computer, and it says so", async () => {
  const there = computerTools({ boxes: onVercel, hosts: () => "" });
  await expect(there.computer!.run({ steps: [] }, asker())).rejects.toThrow("needs a runner of your own");
});

const sends = (has: ReturnType<typeof onOneMachine>, input: object) =>
  (has.run_command!.sends as (input: object, said: string) => boolean)(input, "");
test("with a computer that reaches the outside, a command on the same machine does too", () => {
  const run_command = tool({
    about: "Runs",
    input: z.object({ network: z.optional(z.boolean()) }),
    sends: ({ network }) => network === true,
    run: () => Promise.resolve(""),
  });
  expect(
    sends(
      onOneMachine({ run_command }, () => "*"),
      {},
    ),
  ).toBe(false);
  expect(
    sends(
      onOneMachine({ run_command, ...tools() }, () => "*"),
      {},
    ),
  ).toBe(true);
  expect(
    sends(
      onOneMachine({ run_command, ...tools() }, () => ""),
      {},
    ),
  ).toBe(false);
  expect(
    sends(
      onOneMachine({ run_command, ...tools() }, () => ""),
      { network: true },
    ),
  ).toBe(true);
});

test("a task that has used no computer shows nothing, and nobody can take what isn't there", async () => {
  const id = crypto.randomUUID();
  expect((await pictureOf(db, id, 0, { boxes, hosts: () => "" })).status).toBe(204);
  expect(await handsOn(db, id, Hands.parse({}), { boxes, hosts: () => "" })).toBe(false);
  expect(asked).toEqual([]);
});
