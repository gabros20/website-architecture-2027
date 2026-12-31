import { lost } from "../../lib/lost.ts";
import { moveMessage } from "./actions.ts";
import type { Move } from "./form.ts";

const act = (move: Move) => moveMessage(move).catch(lost);

/** Does something with a message, brings the page up to date, and gives the code of the problem or null. */
export const useAct = () => act;
