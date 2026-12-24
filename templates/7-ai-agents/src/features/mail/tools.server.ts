import { eq } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import { sendMail } from "../../server/mail.server.ts";
import { user } from "../account/tables.server.ts";
import { tool, type Tool } from "../chat/tool.server.ts";

/** Only to the person's own address. With any other, somebody could write to strangers through your domain. */
export const mailTools: Record<string, Tool> = {
  mail_me: tool({
    about: "Sends the person an email, to their own address. Plain text.",
    risk: "confirm",
    // The mail service sends the same key once.
    repeatable: true,
    input: z.object({
      subject: z.string().check(z.minLength(1), z.maxLength(200)),
      text: z.string().check(z.minLength(1), z.maxLength(20_000)),
    }),
    run: async ({ subject, text }, { db, userId, key }) => {
      const [person] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId));
      await sendMail({ to: person!.email, subject, text, key });
      return "Sent.";
    },
  }),
};
