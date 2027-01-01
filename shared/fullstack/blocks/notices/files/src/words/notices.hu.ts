// The bell. What stands in braces comes from the notice.
import type * as en from "./notices.en.ts";

export const noticeWords: typeof en.noticeWords = {
  title: "Értesítések",
  unread: "új",
  new: "Új",
  none: "Még nem történt semmi.",
  read: "Mind olvasott",
  kinds: {
    invited: "Meghívtak ebbe a csapatba: {team}.",
    answered: "{by} válaszolt a kérdésedre: {question}",
  },
};
