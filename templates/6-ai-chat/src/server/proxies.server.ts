import { env } from "./env.server.ts";

/** The servers between a visitor and us, from TRUSTED_PROXIES. Each of them adds the address it saw to the header
 * x-forwarded-for. Without this list two addresses in there count as none, because a visitor can write the first one. */
export const trustedProxies = () =>
  env()
    .TRUSTED_PROXIES?.split(/[\s,]+/)
    .filter(Boolean) ?? [];
