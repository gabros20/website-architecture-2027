import { z } from "../../lib/zod.ts";
import { localeOf, localize } from "../../words/locales.ts";

/** Six digits from the app. People type them with a space in the middle. */
export const AppCode = z.object({
  code: z.string().check(
    z.overwrite((code) => code.replace(/\s/g, "")),
    z.regex(/^\d{6}$/, "appCode"),
  ),
});
/** One of the ten that somebody has put away. */
export const SpareCode = z.object({ code: z.string().check(z.trim(), z.minLength(1, "spareCode")) });

/** The password was right and the code is missing. Stays open until the browser has left, so the form stays busy. */
export function toSecondStep({ callbackURL }: Record<string, unknown>) {
  const next = typeof callbackURL === "string" ? `?${new URLSearchParams({ next: callbackURL })}` : "";
  location.assign(localize("/second-step", localeOf(location.pathname)) + next);
  return new Promise<never>(() => {});
}

/** The key out of the address for the app, for somebody who types it. In groups of four, so nobody loses their place. */
export const keyIn = (uri: string) => (new URL(uri).searchParams.get("secret") ?? "").replace(/(.{4})(?=.)/g, "$1 ");
