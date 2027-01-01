import { createServerFn } from "@tanstack/react-start";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { myAccess } from "./rights.server.ts";

export const readAccess = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => myAccess(await getDb(), context.user.id));
