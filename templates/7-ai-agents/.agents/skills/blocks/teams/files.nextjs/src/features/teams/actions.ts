"use server";

// What the pages of teams do on the server. In TanStack Start these are server functions with the same names.
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import * as members from "./members.server.ts";
import { sendInvitation } from "./page.server.ts";
import { createTeam, join } from "./store.server.ts";
import { Gone, Invite, Joining, NewRole, NewTeam, Out, Rename, Uninvite } from "./input.ts";

/** The store says no by giving nothing: they may not, or it is gone. */
const must = (done: unknown) => {
  if (!done) throw new Expected("changed");
};
const leaves = { leaves: true };

export const addTeam = change(
  NewTeam,
  async ({ id, name }, user) => {
    await createTeam(await getDb(), user.id, name, id);
  },
  leaves,
);
export const renameTeam = change(Rename, async ({ team, name }, user) =>
  must(await members.renameTeam(await getDb(), user.id, team, name)),
);
export const deleteTeam = change(
  Gone,
  async ({ team }, user) => must(await members.deleteTeam(await getDb(), user.id, team)),
  leaves,
);
export const inviteTo = change(Invite, async (to, user) => sendInvitation(await getDb(), user.id, to));
export const uninvite = change(Uninvite, async ({ team, email }, user) =>
  must(await members.cancelInvitation(await getDb(), user.id, team, email)),
);
export const giveRole = change(NewRole, async ({ team, user: userId, role }, user) =>
  must(await members.setRole(await getDb(), user.id, { teamId: team, userId }, role)),
);
export const takeOut = change(Out, async ({ team, user: userId }, user) =>
  must(await members.takeOut(await getDb(), user.id, { teamId: team, userId })),
);
export const joinTeam = change(
  Joining,
  async ({ invitation }, user) => must(await join(await getDb(), user.id, invitation)),
  leaves,
);
