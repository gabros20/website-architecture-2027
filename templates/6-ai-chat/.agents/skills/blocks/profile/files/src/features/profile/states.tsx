import type { States } from "../../lib/state.ts";
import { Profile } from "./Profile.tsx";

const states: States = ({ profile: t }) => ({
  "Name and address": <Profile name="Ada Kern" mail t={t} />,
  "Without mail": <Profile name="Ada Kern" mail={false} t={t} />,
});
export default states;
