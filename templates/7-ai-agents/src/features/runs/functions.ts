import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { listRuns, readTrace } from "./trace.server.ts";

export const getRuns = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => listRuns(await getDb(), context.user.id));

export const getTrace = createServerFn()
  .middleware([signedIn])
  .validator(z.uuid())
  .handler(async ({ context, data }) => {
    const trace = await readTrace(await getDb(), context.user.id, data);
    if (!trace) throw notFound();
    return trace;
  });
