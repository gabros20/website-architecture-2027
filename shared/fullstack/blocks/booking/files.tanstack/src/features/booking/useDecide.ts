import { useRouter } from "@tanstack/react-router";
import type { Decide } from "./booking.ts";
import { decideBooking } from "./functions.ts";

/** Does something with a booking, brings the page up to date, and gives the code of the problem or null. */
export function useDecide() {
  const router = useRouter();
  return async (data: Decide) => {
    try {
      await decideBooking({ data });
      await router.invalidate();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "failed";
    }
  };
}
