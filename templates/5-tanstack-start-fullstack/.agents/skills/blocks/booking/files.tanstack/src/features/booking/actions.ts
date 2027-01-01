// What the plan does on the server. In Next.js this is a Server Action with the same name.
import type { Decide } from "./booking.ts";
import { decideOn } from "./functions.ts";

export const decideBooking = (data: Decide) => decideOn({ data });
