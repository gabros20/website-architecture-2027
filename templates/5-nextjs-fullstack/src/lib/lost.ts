import { unstable_isUnrecognizedActionError } from "next/navigation";

/**
 * For a Server Action that threw: `await action(input).catch(lost)`. Mostly the call never arrived. But a new
 * deployment also gives the actions new names, and a tab from before it asks for the old ones. That one needs the page
 * again, or its buttons would fail until somebody thinks of reloading.
 */
export function lost(error: unknown): "failed" {
  if (unstable_isUnrecognizedActionError(error)) location.reload();
  return "failed";
}
