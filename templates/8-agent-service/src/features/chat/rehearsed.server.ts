import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";
import type { Line } from "../../server/scripted.server.ts";

interface Form {
  type?: string;
  format?: string;
  properties?: Record<string, Form>;
  items?: Form;
}
/** Something that fits into a schema. */
function sample({ type, format, properties = {}, items = {} }: Form): unknown {
  if (type === "object")
    return Object.fromEntries(Object.entries(properties).map(([name, form]) => [name, sample(form)]));
  if (type === "array") return [sample(items)];
  if (type === "integer" || type === "number") return 1;
  if (type === "boolean") return true;
  return format === "uri" ? "https://example.com/" : "Made up by a script";
}

/** What the script says as long as there is no key for a model. It uses the tools it has, so you can try everything:
 * give it an address, ask for a note, let it "ask researcher: …" or "run: ls", or ask it to answer slowly. */
export function rehearsed({ prompt, tools = [] }: LanguageModelV4CallOptions): Line {
  const has = (name: string) => tools.some((tool) => tool.name === name);
  const last = prompt.at(-1);
  const asked = prompt.findLast((message) => message.role === "user")?.content ?? [];
  // The first part has the words. The second one says when they were written.
  const words = typeof asked !== "string" && asked[0]?.type === "text" ? asked[0].text : "";
  const slow = /slowly/i.test(words) ? 60 : 0;
  if (last?.role === "tool") {
    const found = last.content.flatMap((part) =>
      part.type === "tool-result" && (part.output.type === "text" || part.output.type === "error-text")
        ? [part.output.value]
        : [],
    );
    return { say: `This came back: ${found.join(" ").replace(/\s+/g, " ").slice(0, 300)}`, slow };
  }
  const command = /\brun:\s*(.+)/i.exec(words)?.[1];
  if (command && has("run_command")) return { use: [{ name: "run_command", input: { command } }] };
  // Whoever is told to answer with a verdict finds everything fine, or no factory would ever get to its end.
  const first = prompt[0];
  if (first?.role === "system" && first.content.includes('{"ok":')) return { say: '{"ok": true, "remarks": ""}' };
  const form = /in this form: (\{.*\})$/s.exec(words)?.[1];
  if (form) return { say: JSON.stringify(sample(JSON.parse(form) as Form)), slow };
  const others = [...words.matchAll(/\bask ([\w-]+):\s*(.+?)(?=\s*\bask [\w-]+:|$)/gi)];
  if (others.length && has("ask_agent"))
    return { use: others.map(([, to, task]) => ({ name: "ask_agent", input: { to: to!.toLowerCase(), task } })) };
  if (has("read_site")) return { use: [{ name: "read_site", input: { page: /\bpage:\s*(\S+)/i.exec(words)?.[1] } }] };
  const url = /https?:\/\/[^\s"<>]+[^\s"<>.,)]/.exec(words)?.[0];
  if (url && has("open_page")) return { use: [{ name: "open_page", input: { url } }] };
  const note = /note:?\s+(.+)/i.exec(words)?.[1];
  if (note && has("write_note"))
    return { say: "I'll write that down.", use: [{ name: "write_note", input: { note } }] };
  return { say: `I'm a script, because there is no key for a model yet. You wrote: ${words.slice(0, 200)}`, slow };
}
