// The bell. What stands in braces comes from the notice.
import type { Notice } from "../features/notices/notice.ts";

const kinds: Record<Notice["kind"], string> = {
  invited: "You are invited to the team {team}.",
  answered: "{by} answered your question: {question}",
};

export const noticeWords = {
  title: "Notices",
  unread: "new",
  new: "New",
  none: "Nothing has happened yet.",
  read: "Mark all as read",
  kinds,
};
