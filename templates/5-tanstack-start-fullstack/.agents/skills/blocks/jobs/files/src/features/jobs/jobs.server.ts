import { alarm } from "../../server/alarm.server.ts";
import { type Mail, sendMail } from "../../server/mail.server.ts";
import type { Job } from "./store.server.ts";

/** later(tx, "mail", { to, subject, text }). When it runs again after a crash, its key stops a second mail. A service
 * forgets that key: Resend after 24 hours. When its answer got lost and the next try is later, two can arrive. */
export const mail = ({ id, data }: Job) => sendMail({ ...(data as Mail), key: id });
mail.again = true;

/** later(tx, "tell", { text }): an alarm that must not get lost. */
export const tell = ({ data }: Job) => alarm((data as { text: string }).text);
tell.again = true;
