import { inDays, type States } from "../../lib/state.ts";
import { Join } from "./Join.tsx";
import { Team } from "./Team.tsx";
import { Teams } from "./Teams.tsx";

const members = [
  { id: "1", name: "Ada Kern", email: "ada@example.com", role: "owner" as const, since: inDays(-90) },
  { id: "2", name: "Ben Lang", email: "ben@example.com", role: "member" as const, since: inDays(-9) },
];
const team = { id: "1", name: "Print room", role: "owner" as const, me: "1", members, invited: [], canInvite: true };
const invited = [{ email: "cleo@example.com", expiresAt: inDays(6) }];
const open = { id: "1", team: { id: "1", name: "Print room" } };

const states: States = ({ teams: t }) => ({
  "No team yet": <Teams teams={[]} t={t} />,
  "Two teams": <Teams teams={[team, { id: "2", name: "Warehouse", role: "member" }]} t={t} />,
  "As an owner, with an invitation on its way": <Team team={{ ...team, invited }} t={t} />,
  "As an owner, without mail": <Team team={{ ...team, canInvite: false }} t={t} />,
  "As a member": <Team team={{ ...team, me: "2", role: "member" }} t={t} />,
  Invited: <Join invitation={{ state: "open", ...open }} t={t.join} />,
  "Invited, and in it already": <Join invitation={{ state: "in", ...open }} t={t.join} />,
  "Invited with another address": <Join invitation={{ state: "elsewhere" }} t={t.join} />,
  "Invited, and the address isn't confirmed": <Join invitation={{ state: "unconfirmed" }} t={t.join} />,
  "The invitation is over": <Join invitation={{ state: "over" }} t={t.join} />,
});
export default states;
