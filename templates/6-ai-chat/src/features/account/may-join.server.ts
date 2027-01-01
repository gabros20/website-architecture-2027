import { env } from "../../server/env.server.ts";

/**
 * Who may open an account. Everybody, or with SIGN_UP only the addresses and domains that stand there. Accounts that
 * exist already stay. Ask something else here when a list in the settings is not enough, such as your table of customers.
 */
export function mayJoin(email: string) {
  const { SIGN_UP } = env();
  if (!SIGN_UP) return true;
  const address = email.toLowerCase();
  const domain = address.slice(address.lastIndexOf("@") + 1);
  return SIGN_UP.toLowerCase()
    .split(/[\s,]+/)
    .some((one) => (one.includes("@") ? one === address : one === domain));
}
