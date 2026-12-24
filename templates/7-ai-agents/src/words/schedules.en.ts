import type { Repeat } from "../features/schedules/when.ts";
import type { ScheduleState } from "../features/schedules/tables.server.ts";

// The words of the schedules: what the assistant does by itself at a certain time.
export const schedules = {
  title: "Schedules",
  lead: "What the assistant does by itself: a reminder, a summary every Friday. Each time you find the answer among your conversations.",
  drafts: "Proposed by the assistant",
  drafted: "Nothing happens before you switch it on.",
  strangers:
    "Before it proposed this, the assistant had read text that somebody else could have written. Read what it is going to do.",
  yours: "Your schedules",
  none: "Nothing planned yet. Write it below, or tell the assistant what to do and when.",
  states: { draft: "Proposed", on: "On", paused: "Paused", failing: "Paused", over: "Over" } satisfies Record<
    ScheduleState,
    string
  >,
  failing: "It failed three times in a row, so it stopped trying. Look at the last answer, then switch it on again.",
  next: (when: string) => `Next: ${when}`,
  waits: "The last answer waits for your decision.",
  last: "The last answer",
  on: "Switch it on",
  pause: "Pause",
  resume: "Go on",
  edit: "Change",
  cancel: "Cancel",
  save: "Save",
  remove: "Delete",
  sure: "Delete it for good?",
  no: "Keep it",
  add: "Plan something",
  name: "Name",
  task: "What should the assistant do?",
  hint: "It begins a new conversation each time, so write down everything it needs to know.",
  start: "First day",
  time: "Time",
  repeat: "Repeat",
  repeats: {
    once: "Once",
    day: "Every day",
    weekdays: "Monday to Friday",
    week: "Every week",
    month: "Every month",
  } satisfies Record<Repeat, string>,
  mail: "Email me when it's done or needs me",
  rights: "It still asks before it sends or changes something. Then it waits for you, for up to seven days.",
  mails: {
    done: {
      subject: (title: string) => `Done: ${title}`,
      text: "Your assistant has finished what you planned. Read the answer here:",
    },
    waiting: {
      subject: (title: string) => `Your decision: ${title}`,
      text: "Your assistant wants to do something that needs your yes. It waits here for up to seven days:",
    },
    failed: {
      subject: (title: string) => `It didn't work: ${title}`,
      text: "Your assistant couldn't finish what you planned. This is how far it got:",
    },
    paused: {
      subject: (title: string) => `Paused: ${title}`,
      text: "This failed three times in a row, so your assistant has stopped trying. You can switch it on again here:",
    },
  },
};
