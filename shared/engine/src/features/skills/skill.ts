import { visible } from "../../lib/storable.ts";
import { z } from "../../lib/zod.ts";

/** "Weekly report" becomes weekly-report: the form that the Agent Skills format asks for. */
export const nameOf = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 64)
    .replace(/^-|-$/g, "");

/** What to do, for a kind of task. `description` says what it does and when to use it: only that is always in sight. */
export const Skill = z.object({
  name: z.string().check(z.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "skillName"), z.maxLength(64, "skillName")),
  description: z
    .string()
    .check(z.overwrite(visible), z.trim(), z.minLength(1, "skillWhen"), z.maxLength(1024, "skillWhen")),
  // As long as the result of a tool can be. Longer ones would reach the model without their end.
  text: z.string().check(z.overwrite(visible), z.trim(), z.minLength(1, "skillText"), z.maxLength(20_000, "skillText")),
});
export type Skill = z.infer<typeof Skill>;

/**
 * Reads a SKILL.md, see agentskills.io. Only name, description and text count. `allowed-tools` is left out on purpose:
 * a file can't give itself rights. Undefined when it is something else.
 */
export function readSkill(file: string): Skill | undefined {
  const [, head, text] = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(file) ?? [];
  if (head === undefined) return undefined;
  return { name: nameOf(field(head, "name")), description: field(head, "description"), text: text!.trim() };
}

/** One line, a line in quotes, or an indented block after > or |. More of YAML does not occur in these two fields. */
function field(head: string, key: string) {
  const lines = head.split(/\r?\n/);
  const at = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (at < 0) return "";
  const more = lines.slice(at + 1);
  const end = more.findIndex((line) => /^\S/.test(line));
  const first = lines[at]!.slice(key.length + 1).trim();
  const rest = more.slice(0, end < 0 ? undefined : end).map((line) => line.trim());
  const value = [/^[>|][+-]?$/.test(first) ? "" : first, ...rest].filter(Boolean).join(" ");
  if (/^".*"$/.test(value)) return value.slice(1, -1).replace(/\\(["\\])/g, "$1");
  if (/^'.*'$/.test(value)) return value.slice(1, -1).replaceAll("''", "'");
  return value.replace(/\s+#.*$/, "");
}

/** The other way, for a download. JSON's quotes are quotes in YAML too. */
export const writeSkill = ({ name, description, text }: Skill) =>
  `---\nname: ${name}\ndescription: ${JSON.stringify(description.replace(/\s+/g, " "))}\n---\n\n${text}\n`;
