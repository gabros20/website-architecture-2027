import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { hasGithub } from "../../server/github.server.ts";
import { models } from "../../server/models.server.ts";
import { hasSandbox } from "../../server/sandbox.server.ts";
import { signedIn } from "../account/functions.ts";
import { keepAlive, moveOn } from "../runs/start.server.ts";
import { Added, Commands } from "./build.ts";
import * as store from "./store.server.ts";
import { removeBoxes } from "./tools.server.ts";

/** Whether this app can build at all. Without a sandbox or GitHub there is no page for it. */
export const canBuild = createServerFn()
  .middleware([signedIn])
  .handler(() => hasSandbox() && hasGithub());

export const getBuilds = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const db = await getDb();
    return {
      projects: await store.listProjects(db, context.user.id),
      builds: await store.listBuilds(db, context.user.id),
    };
  });

/** The address at GitHub. The page opens it. */
export const goToGithub = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.enum(["signIn", "choose"]))
  .handler(({ context, data }) => store.toGithub(context.user.id, data));

export const saveCommands = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.uuid(), commands: Commands }))
  .handler(async ({ context, data }) => {
    await store.setCommands(await getDb(), context.user.id, data.id, data.commands);
  });

/** What the person writes themselves. It begins at once. */
export const addBuild = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Added)
  .handler(async ({ context, data: { project, ...wish } }) => {
    const db = await getDb();
    await db.transaction(async (tx) => {
      const id = await store.makeBuild(tx, context.user.id, project, { ...wish, model: models()[0]!.id });
      await store.startBuild(tx, context.user.id, id!);
    });
    keepAlive(getRequest(), moveOn(db));
  });

const change = { start: store.startBuild, stop: store.stopBuild, delete: store.deleteBuild };

export const changeBuild = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.uuid(), to: z.enum(["start", "stop", "delete"]) }))
  .handler(async ({ context, data }) => {
    const db = await getDb();
    await change[data.to](db, context.user.id, data.id);
    keepAlive(getRequest(), data.to === "delete" ? removeBoxes(data.id) : moveOn(db));
  });
