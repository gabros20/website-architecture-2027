export interface CalendarEvent {
  /** Stays the same for ever. With it a calendar finds the entry again. */
  uid: string;
  /** Counts the changes. A calendar ignores what is older than it has. */
  version: number;
  starts: Date;
  ends: Date;
  title: string;
  text: string;
  /** Whose event it is, and who comes. Mail programs show an invitation only when it is for the address it went to. */
  organizer?: string;
  attendee?: string;
  cancelled?: boolean;
}

const stamp = (moment: Date) => moment.toISOString().replace(/[-:]|\.\d+/g, "");
const literal = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r\n?|\n/g, "\\n");
// An address is a mark in this format, so nothing of it may end the line or the mark.
const address = (email: string) => `mailto:${email.replace(/[\s"<>]/g, "")}`;

/** A line has 75 bytes at most. Longer ones go on after a space, and never in the middle of a letter. */
function fold(line: string) {
  const lines = [""];
  let size = 0;
  for (const letter of line) {
    const bytes = Buffer.byteLength(letter);
    if (size + bytes > 74) {
      lines.push("");
      size = 0;
    }
    lines[lines.length - 1] += letter;
    size += bytes;
  }
  return lines.join("\r\n ");
}

/**
 * A calendar file (RFC 5545). REQUEST puts an entry into the calendar of whoever gets the mail, CANCEL takes it out,
 * PUBLISH is for a file or an address to subscribe to. All times are in UTC, so it needs no description of time zones.
 */
export function ics(method: "REQUEST" | "CANCEL" | "PUBLISH", events: CalendarEvent[], now = new Date()) {
  const lines = events.flatMap((one) => [
    "BEGIN:VEVENT",
    `UID:${one.uid}`,
    `SEQUENCE:${one.version}`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(one.starts)}`,
    `DTEND:${stamp(one.ends)}`,
    `SUMMARY:${literal(one.title)}`,
    `DESCRIPTION:${literal(one.text)}`,
    `STATUS:${one.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    ...(one.organizer ? [`ORGANIZER:${address(one.organizer)}`] : []),
    ...(one.attendee
      ? [`ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:${address(one.attendee)}`]
      : []),
    "END:VEVENT",
  ]);
  const head = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//site//booking//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
  ];
  return `${[...head, ...lines, "END:VCALENDAR"].map(fold).join("\r\n")}\r\n`;
}
