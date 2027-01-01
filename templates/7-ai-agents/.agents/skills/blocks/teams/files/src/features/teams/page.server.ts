import { and, eq, gt } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { mailWorks, sendMail } from "../../server/mail.server.ts";
import { localize, type Locale } from "../../words/locales.ts";
import { teamMails } from "../../words/team-mails.ts";
import { user } from "../account/tables.server.ts";
import { allow } from "../limits/store.server.ts";
import { invitationsOf, membersOf } from "./members.server.ts";
import { invite, roleIn } from "./store.server.ts";
import { invitations, teamMembers, teams } from "./tables.server.ts";
import { isId } from "./input.ts";

/** What the page of a team shows. Null for somebody outside, as for a team that doesn't exist. */
export async function teamPage(db: Db, userId: string, teamId: string) {
  if (!isId(teamId)) return null;
  const [team] = await db
    .select({ id: teams.id, name: teams.name, role: teamMembers.role })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(and(eq(teamMembers.userId, userId), eq(teamMembers.teamId, teamId)));
  if (!team) return null;
  const [members, invited] = await Promise.all([membersOf(db, userId, teamId), invitationsOf(db, userId, teamId)]);
  return { ...team, me: userId, members, invited, canInvite: mailWorks() };
}

/** What the page behind the link of an invitation shows. Only whoever it was sent to hears the name of the team. */
export async function invitationPage(db: Db, userId: string, id: string) {
  const [[found], [person]] = await Promise.all([
    db
      .select({ team: { id: teams.id, name: teams.name }, email: invitations.email })
      .from(invitations)
      .innerJoin(teams, eq(teams.id, invitations.teamId))
      // An id that can't be one finds nothing.
      .where(and(eq(invitations.id, isId(id) ? id : crypto.randomUUID()), gt(invitations.expiresAt, new Date()))),
    db.select({ email: user.email, isConfirmed: user.emailVerified }).from(user).where(eq(user.id, userId)),
  ]);
  if (!found || !person) return { state: "over" as const };
  if (found.email !== person.email.toLowerCase()) return { state: "elsewhere" as const };
  if (!person.isConfirmed) return { state: "unconfirmed" as const };
  const isIn = (await roleIn(db, userId, found.team.id)) !== null;
  return { state: isIn ? ("in" as const) : ("open" as const), id, team: found.team };
}
export type Invitation = Awaited<ReturnType<typeof invitationPage>>;

/** So many invitations can one person send in a day. They go to strangers, in our name. */
const INVITATIONS = { most: 50, seconds: 24 * 3600 };

/** Makes an invitation and sends it. The link before this one stops, so sending it again is the same call. */
export async function sendInvitation(db: Db, ownerId: string, to: { team: string; email: string; locale: Locale }) {
  if (!mailWorks()) throw new Expected("failed");
  if ((await roleIn(db, ownerId, to.team)) !== "owner") throw new Expected("changed");
  if (!(await allow(db, `invite:${ownerId}`, INVITATIONS))) throw new Expected("tooManyInvitations");
  const id = await invite(db, ownerId, to.team, to.email);
  if (!id) throw new Expected("failed");
  await sendMail({ to: to.email, ...teamMails[to.locale].invite(env().SITE_URL + localize(`/join/${id}`, to.locale)) });
}
