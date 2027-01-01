import { inDays, type States } from "../../lib/state.ts";
import { Notices } from "./Notices.tsx";

const states: States = ({ notices: t }) => ({
  "Nothing yet": <Notices notices={[]} t={t} />,
  "One is new": (
    <Notices
      notices={[
        { id: "2", what: { kind: "invited", team: "Print room" }, readAt: null, createdAt: inDays(-0.1) },
        {
          id: "1",
          what: { kind: "answered", by: "Ben", question: "Who has the key for the back door?" },
          readAt: inDays(-1),
          createdAt: inDays(-2),
        },
      ]}
      t={t}
    />
  ),
});
export default states;
