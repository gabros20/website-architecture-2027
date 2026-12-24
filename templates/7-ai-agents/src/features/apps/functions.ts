import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { signedIn } from "../account/functions.ts";
import { appsMayAsk, ourMcp } from "./login.server.ts";
import { askingOf, disconnectApps, listApps } from "./store.server.ts";

/** The app that wants in. Undefined when we don't know it. */
export const getAsking = createServerFn()
  .middleware([signedIn])
  .validator(z.string().check(z.maxLength(8_000)))
  .handler(async ({ data }) => (appsMayAsk() ? askingOf(await getDb(), data) : undefined));

/** The apps that this person let in, and our address for them. Undefined when this site lets no app in. */
export const getApps = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) =>
    appsMayAsk()
      ? { address: ourMcp(), site: env().SITE_URL, apps: await listApps(await getDb(), context.user.id) }
      : undefined,
  );

export const disconnectApp = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.string().check(z.maxLength(2_000)))
  .handler(async ({ context, data }) => {
    await disconnectApps(await getDb(), context.user.id, data);
  });
