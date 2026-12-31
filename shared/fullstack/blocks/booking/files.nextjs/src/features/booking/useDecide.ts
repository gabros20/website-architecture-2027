import { lost } from "../../lib/lost.ts";
import { decideBooking } from "./actions.ts";
import type { Decide } from "./booking.ts";

const decide = (to: Decide) => decideBooking(to).catch(lost);

/** Does something with a booking, brings the page up to date, and gives the code of the problem or null. */
export const useDecide = () => decide;
