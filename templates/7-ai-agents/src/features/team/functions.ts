import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { models } from "../../server/models.server.ts";
import { signedIn } from "../account/functions.ts";
import { keepAlive, moveOn } from "../runs/start.server.ts";
import { toolsOf } from "../runs/tools.server.ts";
import * as plans from "./plans.server.ts";
import * as store from "./store.server.ts";
import { Member, Task } from "./member.ts";

/** The team, and what somebody can choose for a member. */
export const getTeam = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const db = await getDb();
    const tools = await toolsOf(db, context.user.id);
    return {
      members: await store.listMembers(db, context.user.id),
      tools: Object.keys(tools).filter((name) => !tools[name]!.own),
      models: models().map(({ id, name }) => ({ id, name })),
    };
  });

/** With an id it changes that one. */
export const saveMember = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ member: Member, id: z.optional(z.uuid()) }))
  .handler(async ({ context, data }) => {
    await store.saveMember(await getDb(), context.user.id, data.member, data.id);
  });

export const deleteMember = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.uuid())
  .handler(async ({ context, data }) => {
    await store.deleteMember(await getDb(), context.user.id, data);
  });

export const getPlans = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const db = await getDb();
    return {
      plans: await plans.listPlans(db, context.user.id),
      names: (await store.listMembers(db, context.user.id)).map((member) => member.name),
    };
  });

/** The helpers of one call in a conversation. */
export const getHelpers = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ run: z.uuid(), call: z.string().check(z.maxLength(200)) }))
  .handler(async ({ context, data }) => plans.readPlan(await getDb(), context.user.id, `${data.run}:${data.call}`));

/** A task that the person writes themselves. It begins at once. */
export const addTask = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Task)
  .handler(async ({ context, data }) => {
    const db = await getDb();
    const wish = { userId: context.user.id, title: data.title, model: models()[0]!.id, steps: [data] };
    const { id } = await plans.makePlan(db, wish);
    await plans.advance(db, id);
    keepAlive(getRequest(), moveOn(db));
  });

const change = { start: plans.startPlan, stop: plans.stopPlan, delete: plans.deletePlan };

export const changePlan = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.uuid(), to: z.enum(["start", "stop", "delete"]) }))
  .handler(async ({ context, data }) => {
    const db = await getDb();
    await change[data.to](db, context.user.id, data.id);
    await plans.advance(db, data.id);
    keepAlive(getRequest(), moveOn(db));
  });
