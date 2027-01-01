"use server";

// What the account page does on the server. In TanStack Start this is a server function with the same name.
import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { rename } from "./profile.server.ts";
import { NewName } from "./input.ts";

export const changeName = change(NewName, async ({ name }, user) => {
  await rename(await getDb(), user.id, name);
});
