import { z } from "../lib/zod.ts";

const isHere = (host: string) => /^(?:(?:.+\.)?localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(host);

/** The address of the site, without a slash at its end. In production it needs https, except on this computer: without
 * it the browser sends the session of a person, and a mail the link for a new password, for everybody on the way to read. */
export const SiteUrl = z.pipe(
  z.url({ protocol: /^https?$/ }).check(
    z.refine((url) => {
      const at = URL.parse(url);
      return at?.protocol === "https:" || process.env.NODE_ENV !== "production" || isHere(at?.hostname ?? "");
    }),
  ),
  z.transform((url: string) => url.replace(/\/$/, "")),
);
