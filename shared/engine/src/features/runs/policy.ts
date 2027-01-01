/** What can go wrong when a tool runs. A tool that says nothing counts as "confirm". With "confirm_each" the person can't
 * say "don't ask again": for money, and for what can't be undone. */
export type Risk = "read" | "safe_write" | "draft_only" | "confirm" | "confirm_each" | "deny";

export interface Traits {
  risk?: Risk;
  /** What comes back: words that strangers could have written, or what only this person may see. */
  gives?: readonly ("strangers" | "private")[];
  /** Something leaves for the outside. */
  sends?: boolean | undefined;
  /** Running it twice does no harm, so it may run again after a crash. Tools that only read always may. */
  repeatable?: boolean;
}

/** So many days "don't ask again" holds. */
export const RULE_DAYS = 90;

/** What a conversation has read so far. It never forgets. */
export interface Seen {
  strangers: boolean;
  private: boolean;
}

export const mayRepeat = ({ risk, repeatable }: Pick<Traits, "risk" | "repeatable">) => repeatable ?? risk === "read";

/**
 * Whether a tool runs, needs a person, or never runs. `always` is a rule of the person: "don't ask me about this tool".
 *
 * Words of strangers, private data and a way out: a conversation gets two of the three. With all of them, one sentence
 * on a web page could send somebody's files away, and nobody can tell such a sentence reliably. So then a person
 * decides, whatever the rule says.
 */
export function policy(tool: Traits, seen: Seen, always = false): "run" | "ask" | "refuse" {
  const { risk = "confirm", sends } = tool;
  if (risk === "deny") return "refuse";
  if (risk === "confirm_each") return "ask";
  if (sends && seen.strangers && seen.private) return "ask";
  return risk === "confirm" && !always ? "ask" : "run";
}

/** What the conversation has read after these tools ran. */
export const seenAfter = (seen: Seen, tools: Pick<Traits, "gives">[]): Seen => ({
  strangers: seen.strangers || tools.some((t) => t.gives?.includes("strangers")),
  private: seen.private || tools.some((t) => t.gives?.includes("private")),
});
