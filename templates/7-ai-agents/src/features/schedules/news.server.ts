import { and, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { mailWorks, sendMail } from "../../server/mail.server.ts";
import { loadWords, localize } from "../../words/index.ts";
import { user } from "../account/tables.server.ts";
import type { Status } from "../chat/part.ts";
import { runs } from "../chat/tables.server.ts";
import type { Schedule } from "./store.server.ts";
import { schedules } from "./tables.server.ts";

/** Tells the person how a scheduled answer went, when they want a mail. For every other answer this does nothing. */
export async function tellOwner(db: Db, runId: string, status: Status | undefined) {
  if (!status || status === "working" || status === "away" || status === "stopped") return;
  const [row] = await db
    .select({ schedule: schedules, threadId: runs.threadId })
    .from(schedules)
    .innerJoin(runs, eq(runs.id, schedules.runId))
    .where(and(eq(schedules.runId, runId), eq(schedules.mail, true)));
  const kind = status === "done" || status === "waiting" ? status : "failed";
  if (row) await write(db, row.schedule, kind, `/chat/${row.threadId}`, `${runId}:${status}`);
}

export const tellPaused = async (db: Db, schedule: Schedule) =>
  schedule.mail && write(db, schedule, "paused", "/assistant/schedules", `${schedule.runId}:paused`);

type News = "done" | "waiting" | "failed" | "paused";

async function write(db: Db, { userId, title, locale }: Schedule, kind: News, path: string, key: string) {
  if (!mailWorks()) return;
  const [person] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId));
  const words = (await loadWords(locale)).schedules.mails[kind];
  // Not the answer itself: it can be private, and mail is read on the way.
  const text = `${words.text}\n\n${env().SITE_URL}${localize(path, locale)}`;
  await sendMail({ to: person!.email, subject: words.subject(title), text, key });
}
