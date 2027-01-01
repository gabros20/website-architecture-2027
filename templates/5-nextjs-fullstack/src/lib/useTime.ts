import { useLanguage } from "../words/client.tsx";
import { useReady } from "./ready.ts";

/**
 * Moments in the language of the page and the hours of whoever reads it: `day` is "8 Jan 2027", `time` has the clock too.
 * The server can't know where somebody is. Until React is there it is UTC, and the clock says so.
 */
export function useTime() {
  const { intl } = useLanguage();
  const isReady = useReady();
  const zone = isReady ? {} : { timeZone: "UTC" };
  const day = new Intl.DateTimeFormat(intl, { dateStyle: "medium", ...zone });
  const time = new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short", ...zone });
  return { day: (at: Date) => day.format(at), time: (at: Date) => time.format(at) + (isReady ? "" : " UTC") };
}
