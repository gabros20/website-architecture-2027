import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { Skill } from "./skill.ts";
import * as store from "./store.server.ts";

export const getSkills = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => store.listSkills(await getDb(), context.user.id));

/** With `instead` it takes the place of that one. */
export const writeSkill = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ skill: Skill, instead: z.optional(z.uuid()) }))
  .handler(async ({ context, data }) => {
    await store.saveSkill(await getDb(), context.user.id, data.skill, data.instead);
  });

export const acceptSkill = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.uuid())
  .handler(async ({ context, data }) => {
    await store.acceptSkill(await getDb(), context.user.id, data);
  });

export const deleteSkill = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.uuid())
  .handler(async ({ context, data }) => {
    await store.deleteSkill(await getDb(), context.user.id, data);
  });
