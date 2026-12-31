import { createHash } from "node:crypto";
import { forLog } from "../../lib/log.server.ts";

export interface Fault {
  key: string;
  what: string;
  place: string;
}

/** Code of others. An error is best known by the first place that is yours. */
const THEIRS = /node_modules|_libs|\bnode:|\bbun:|\bnative\b|<anonymous>/;

/** What comes after these words in quotes is a name of the code, such as `column "paid_at"`. */
const NAMED = "column|constraint|evaluating|function|index|module|named|package|reading|relation|table";
const QUOTED = new RegExp(`(?<!\\w|\\b(?:${NAMED}) )(["'\`])(?:(?!\\1).)+(?:\\1(?!\\w)|$)`, "g");

/** Takes out what could be about a person: addresses, links, ids and whatever else stands in quotes. The answers 401 or
 * 503 of a service stay. A quote that nobody closes goes on to the end. */
const clean = (text: string) =>
  text
    .replace(/\w+:\/\/\S+/g, "(link)")
    .replace(/\S+@\S+/g, "(address)")
    .replace(QUOTED, "(…)")
    .replace(/\b(?![45]\d\d\b)(?=\w*\d)[\w-]+/g, "#")
    .slice(0, 200);

/** What a chat or a model may hear of an error: its kind, and what a service answered, such as "StripeError 503". Any
 * other word can be one that somebody typed, also without quotes. */
export function kindOf(text: string) {
  const line = text.split("\n")[0]!;
  const name = /^\W*([A-Z]\w*(?:Error|Exception))\b/.exec(line)?.[1] ?? "Error";
  const answers = line.match(/\b[45]\d\d\b|\bE(?:CONN|TIMEDOUT|NOTFOUND|HOSTUNREACH|PIPE)[A-Z]*\b/g) ?? [];
  return [name, ...new Set(answers)].join(" ");
}

/** Reads an error out of what goes to the log. Null when it is only a line, when somebody left before the answer, and
 * for "JOB mail: …", which has an alarm of its own. */
export function readFault(logged: unknown[]): Fault | null {
  // Somebody can have typed 200 KB of it, and what follows is slow with long lines.
  const lines = logged
    .map((one) => String(forLog(one)))
    .join(" ")
    .split("\n");
  const text = lines.map((line) => line.slice(0, 500)).join("\n");
  if (!/\n[ \t]+at /.test(text) || /^[A-Z]+ [\w-]+: /.test(text)) return null;
  // The last reason says most: "Failed query" is always caused by something.
  const reasons = text.split("\ncaused by ").toReversed();
  const what = clean(reasons[0]!.split("\n")[0]!.replace(/^\W+/, ""));
  if (what.startsWith("AbortError")) return null;
  const places = reasons.flatMap((reason) => reason.split("\n").filter((line) => /^\s+at /.test(line)));
  const [, name = "", file = ""] =
    /at (?:async )?(?:(.+?) )?\(?([^()\s]+)\)?$/.exec(places.find((line) => !THEIRS.test(line)) ?? "") ?? [];
  // Lines move with every release, so they don't make it another error.
  const key = createHash("sha256").update(`${what}\n${name}`).digest("base64url").slice(0, 22);
  return { key, what, place: [name, file.replace(/^.*[/\\]/, "")].filter(Boolean).join(" in ") };
}
