import { createServerFn } from "@tanstack/react-start";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { hasSecondStep } from "./second-step.server.ts";

export const readSecondStep = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => hasSecondStep(await getDb(), context.user.id));
