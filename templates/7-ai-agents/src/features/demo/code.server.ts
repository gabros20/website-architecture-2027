// The page shows the code that runs, read from the files at build time. It cannot be out of date.
import mail from "../mail/tools.server.ts?raw";
import operate from "../runs/operate.server.ts?raw";
import policy from "../runs/policy.ts?raw";
import { quote } from "./quote.ts";

export const code = {
  perform: quote(operate, "async function perform("),
  prepare: quote(operate, "for (const op of lost) {"),
  tool: quote(mail, "mail_me: tool({"),
  policy: quote(policy, "export function policy("),
};
