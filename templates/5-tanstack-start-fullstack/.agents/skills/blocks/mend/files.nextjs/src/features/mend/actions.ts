"use server";

import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { wake } from "../jobs/wake.server.ts";
import { Decision } from "./form.ts";
import { letGo, tryAgain } from "./store.server.ts";

export const decideJob = change(Decision, async ({ what, ...seen }, user) => {
  const act = what === "again" ? tryAgain : letGo;
  if (!(await act(await getDb(), user.id, seen))) throw new Expected("changed");
  wake();
});
