import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * False on the server and until React has taken the page over, then true. A button that needs React stays off until
 * then: `disabled={!useReady()}`. Without it an early click is lost, and the browser sends the form by itself.
 */
export const useReady = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
