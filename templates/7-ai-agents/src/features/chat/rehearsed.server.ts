import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";
import type { Line } from "../../server/scripted.server.ts";
import { sourcesIn } from "./sources.ts";

/** What the app answers while no model is connected. It really looks into the files, so everything can be tried. */
export function rehearsed({ prompt, tools }: LanguageModelV4CallOptions): Line {
  const last = prompt.at(-1);
  const asked = prompt.findLast((m) => m.role === "user")?.content[0];
  const question = asked?.type === "text" ? asked.text : "";
  if (last?.role === "user" && /\be-?mail\b/i.test(question) && tools?.some((t) => t.name === "mail_me"))
    return { use: [{ name: "mail_me", input: { subject: "What you asked for", text: question } }] };
  // Whoever writes the name of a tool gets to see it work: "localhost_find ink".
  const named = tools?.find((t) => t.type === "function" && question.includes(t.name));
  if (last?.role === "user" && named?.type === "function") {
    const words = question.replace(named.name, "").trim();
    const names = Object.keys((named.inputSchema as { properties?: object }).properties ?? {});
    return { use: [{ name: named.name, input: Object.fromEntries(names.map((name) => [name, words])) }] };
  }
  if (last?.role === "user" && tools?.some((t) => t.name === "search_files"))
    return { use: [{ name: "search_files", input: { query: question.slice(0, 500) } }] };

  const result = last?.role === "tool" ? last.content.at(-1) : undefined;
  if (result?.type === "tool-result" && result.toolName === "mail_me")
    return { say: result.output.type === "text" ? "The email is on its way." : "All right, I didn't send it." };
  const text = result?.type === "tool-result" && result.output.type === "text" ? result.output.value : "";
  if (result?.type === "tool-result" && result.toolName === named?.name)
    return { say: `The tool said: ${text || "nothing"}` };
  const [first] = sourcesIn(true, text).sources ?? [];
  const passage = first && (JSON.parse(text) as { sources: { text: string }[] }).sources[0]!.text.slice(0, 300);
  const found = first ? `This fits best in your files [${first.n}]:\n\n> ${passage!.replaceAll("\n", "\n> ")}\n\n` : "";
  return {
    slow: 15,
    say: `You wrote: “${question.slice(0, 200)}”\n\n${found}No model is connected yet, so this answer comes from a script. Put a key into \`.env\` and restart:\n\n- \`ANTHROPIC_KEY\`, \`OPENAI_KEY\` or \`OPENROUTER_KEY\`\n- or \`MODEL_URL\` and \`MODEL_NAME\` for a model on your own machine\n\nEverything else already works: this conversation is saved, and the answer **counts against your limits**.`,
  };
}
