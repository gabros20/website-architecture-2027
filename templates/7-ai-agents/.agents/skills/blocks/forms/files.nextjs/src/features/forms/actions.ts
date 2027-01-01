"use server";

import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { wake } from "../jobs/wake.server.ts";
import { Move } from "./form.ts";
import { release, remove } from "./store.server.ts";

export const moveMessage = change(Move, async ({ id, to }, user) => {
  const move = to === "mail" ? release : remove;
  if (!(await move(await getDb(), user.id, id))) throw new Expected("changed");
  wake();
});
