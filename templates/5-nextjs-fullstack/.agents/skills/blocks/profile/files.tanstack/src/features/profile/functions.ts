import { createServerFn } from "@tanstack/react-start";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { rename } from "./profile.server.ts";
import { NewName } from "./input.ts";

export const saveName = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(NewName)
  .handler(async ({ data, context }) => {
    await rename(await getDb(), context.user.id, data.name);
  });
