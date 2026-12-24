import recorded from "./recording.json";

/** When the server dies on the start page. */
export const moments = ["never", "price", "wait", "order"] as const;
export type Moment = (typeof moments)[number];

/** What happened, one after the other. `recording.test.ts` records it from the real engine and from a loop of the AI SDK. */
export type Event =
  | "model"
  | "price"
  | "asks"
  | "yes"
  | "order"
  | "dies"
  /** Another server goes on by itself. */
  | "goesOn"
  /** Nobody goes on, so the person has to start it again. */
  | "again"
  | "unknown"
  | "done";

export type Recording = Record<Moment, { ours: Event[]; loop: Event[] }>;

export const recording = recorded as Recording;

export const count = (events: Event[], event: Event) => events.filter((one) => one === event).length;
