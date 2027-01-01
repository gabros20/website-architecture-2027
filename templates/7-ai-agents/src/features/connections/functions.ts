import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { shapeOf } from "../runs/operate.server.ts";
import { dropRule, listRules } from "../runs/store.server.ts";
import { toolsOf } from "../runs/tools.server.ts";
import { connect, disconnect, listConnections, lookAgain, setMode } from "./store.server.ts";
import { Added, Mode } from "./connection.ts";

export const getConnections = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => listConnections(await getDb(), context.user.id));

/** `go` is the login of the service. The page opens it. */
export const addConnection = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Added)
  .handler(async ({ context, data }) =>
    connect(await getDb(), context.user.id, data.url, data.token || undefined, data.back),
  );

export const askAgain = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.uuid(), back: Added.shape.back }))
  .handler(async ({ context, data }) => lookAgain(await getDb(), context.user.id, data.id, data.back));

export const chooseMode = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(
    z.object({
      id: z.uuid(),
      name: z.string().check(z.maxLength(500)),
      mode: Mode,
      seen: z.string().check(z.maxLength(100)),
    }),
  )
  .handler(async ({ context, data }) => {
    await setMode(await getDb(), context.user.id, data);
  });

/** What the assistant does without a question, because the person said so. Not what has changed since: there it asks. */
export const getAllowed = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const db = await getDb();
    const [rules, tools] = await Promise.all([listRules(db, context.user.id), toolsOf(db, context.user.id)]);
    const same = (rule: (typeof rules)[number]) => tools[rule.tool] && shapeOf(tools[rule.tool]!) === rule.shape;
    return rules.filter(same).map(({ tool, until }) => ({ tool, until }));
  });

export const askMeAgain = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.string().check(z.maxLength(200)))
  .handler(async ({ context, data }) => {
    await dropRule(await getDb(), context.user.id, data);
  });

export const removeConnection = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.uuid())
  .handler(async ({ context, data }) => {
    await disconnect(await getDb(), context.user.id, data);
  });
