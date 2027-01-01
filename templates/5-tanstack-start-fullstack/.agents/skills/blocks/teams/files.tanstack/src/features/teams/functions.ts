import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { cancelInvitation, deleteTeam, renameTeam, setRole, takeOut } from "./members.server.ts";
import { invitationPage, sendInvitation, teamPage } from "./page.server.ts";
import { createTeam, join, teamsOf } from "./store.server.ts";
import { Gone, Invite, Joining, NewRole, NewTeam, Out, Rename, Uninvite } from "./input.ts";

/** The store says no by giving nothing: they may not, or it is gone. */
const must = (done: unknown) => {
  if (!done) throw new Expected("changed");
};
const Id = z.string().check(z.maxLength(100));

export const readTeams = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => teamsOf(await getDb(), context.user.id));

export const readTeam = createServerFn()
  .middleware([signedIn])
  .validator(Id)
  .handler(async ({ data, context }) => {
    const team = await teamPage(await getDb(), context.user.id, data);
    if (!team) throw notFound();
    return team;
  });

export const readInvitation = createServerFn()
  .middleware([signedIn])
  .validator(Id)
  .handler(async ({ data, context }) => invitationPage(await getDb(), context.user.id, data));

export const add = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(NewTeam)
  .handler(async ({ data, context }) => {
    await createTeam(await getDb(), context.user.id, data.name, data.id);
  });

export const rename = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Rename)
  .handler(async ({ data, context }) => must(await renameTeam(await getDb(), context.user.id, data.team, data.name)));

export const remove = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Gone)
  .handler(async ({ data, context }) => must(await deleteTeam(await getDb(), context.user.id, data.team)));

export const invite = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Invite)
  .handler(async ({ data, context }) => sendInvitation(await getDb(), context.user.id, data));

export const cancel = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Uninvite)
  .handler(async ({ data, context }) =>
    must(await cancelInvitation(await getDb(), context.user.id, data.team, data.email)),
  );

export const role = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(NewRole)
  .handler(async ({ data, context }) => {
    const member = { teamId: data.team, userId: data.user };
    must(await setRole(await getDb(), context.user.id, member, data.role));
  });

export const out = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Out)
  .handler(async ({ data, context }) =>
    must(await takeOut(await getDb(), context.user.id, { teamId: data.team, userId: data.user })),
  );

export const accept = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Joining)
  .handler(async ({ data, context }) => must(await join(await getDb(), context.user.id, data.invitation)));
