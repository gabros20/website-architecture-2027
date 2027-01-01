import { inDays, type States } from "../../lib/state.ts";
import { People } from "./People.tsx";
import { Person } from "./Person.tsx";

const ada = { id: "1", name: "Ada Kern", email: "ada@example.com", createdAt: inDays(-90), suspended: null };
const one = { ...ada, confirmed: true, since: null, isStaff: false, history: [] };

const states: States = ({ staff: t }) => ({
  "Everybody, and there are more": (
    <People
      people={[ada, { ...ada, id: "2", name: "Ben Lang", email: "ben@example.com", suspended: "spam" }]}
      q=""
      isCut
      t={t}
    />
  ),
  "Nobody has this name": <People people={[]} q="zoe" isCut={false} t={t} />,
  "Somebody without a history": <Person person={{ ...one, confirmed: false }} t={t} />,
  Suspended: (
    <Person
      person={{
        ...one,
        suspended: "money",
        since: inDays(-1),
        history: [
          { id: "2", by: "Cleo Staff", did: "suspend", reason: "money", createdAt: inDays(-1) },
          { id: "1", by: null, did: "restore", reason: null, createdAt: inDays(-30) },
        ],
      }}
      t={t}
    />
  ),
  "One of the staff": <Person person={{ ...one, isStaff: true }} t={t} />,
});
export default states;
