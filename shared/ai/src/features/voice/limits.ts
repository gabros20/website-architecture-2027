/** A recording stops by itself after this many seconds. */
export const LONGEST = 300;

/** The most bytes in one request. Vercel refuses a body over 4.5 MB before it reaches us. */
export const MOST = 4_000_000;

/** What browsers record, best first, and the ending each one gets. Services read the format from the ending. */
export const KINDS = { "audio/webm": "webm", "audio/mp4": "mp4", "audio/ogg": "ogg" };

/** The most letters that are read aloud in one go. A longer answer comes in pieces, so the first is there quickly. */
export const PIECE = 600;
