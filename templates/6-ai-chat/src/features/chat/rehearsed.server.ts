import type { Line } from "../../server/scripted.server.ts";
import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";

/** What the app answers while no model is connected. */
export function rehearsed(request: LanguageModelV4CallOptions): Line {
  const last = request.prompt.findLast((m) => m.role === "user");
  const asked = last?.content.flatMap((p) => (p.type === "text" ? [p.text] : [])).join(" ") ?? "";
  return {
    slow: 15,
    say: `You wrote: “${asked.slice(0, 200)}”\n\nNo model is connected yet, so this answer comes from a script. Put a key into \`.env\` and restart:\n\n- \`ANTHROPIC_KEY\`, \`OPENAI_KEY\` or \`OPENROUTER_KEY\`\n- or \`MODEL_URL\` and \`MODEL_NAME\` for a model on your own machine\n\nEverything else already works: this conversation is saved, and the answer **counts against your limits**.`,
  };
}
