import { useRouter } from "@tanstack/react-router";
import type { Move } from "./form.ts";
import { moveMessage } from "./functions.ts";

/** Does something with a message, brings the page up to date, and gives the code of the problem or null. */
export function useAct() {
  const router = useRouter();
  return async (data: Move) => {
    try {
      await moveMessage({ data });
      await router.invalidate();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "failed";
    }
  };
}
