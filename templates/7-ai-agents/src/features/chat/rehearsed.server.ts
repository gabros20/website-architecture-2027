import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";
import type { Line } from "../../server/scripted.server.ts";
import { sourcesIn } from "./sources.ts";

/** What it makes when somebody asks for a chart, a table or a page. */
const samples: Record<string, object> = {
  chart: {
    title: "Ink sold in a week",
    type: "line",
    unit: " l",
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    series: [
      { name: "Blue", values: [12, 14, 13, 19, 24, 31, 22] },
      { name: "Red", values: [8, 7, 9, 9, 12, 15, null] },
    ],
  },
  table: {
    title: "Prices of ink",
    columns: ["Color", "Price in euros"],
    rows: [
      ["Blue", 4],
      ["Red", 5.5],
    ],
  },
  schedule: {
    title: "Ink of the week",
    question: "Look in my files how much ink we used in the last seven days, and make a chart of it.",
    start: "2027-01-01",
    time: "08:00",
    repeat: "week",
    mail: true,
  },
  team: {
    tasks: [
      { title: "Blue ink", task: "Find out what blue ink costs, and say where it stands." },
      { title: "Red ink", task: "Find out what red ink costs, and say where it stands." },
    ],
  },
  // Longer than an answer waits with its server, so the tests see it sleep.
  command: { command: "sleep 17; expr 12 \\* 45" },
  build: { project: "ada/ink", title: "News", task: "Add a file NEWS.md that says that ink has a price list now." },
  plan: {
    title: "A letter to the ink shop",
    tasks: [
      { title: "Look up the last order", task: "Look in the files for the last order of ink." },
      { title: "Write the letter", task: "Write a short letter that orders the same again.", after: [1] },
    ],
  },
  skill: {
    name: "ink-order",
    description: "Orders ink. Use it when ink runs low or somebody asks for ink.",
    text: "1. Look in the files for the last order.\n2. Ask which colors are missing.\n3. Write the order as a table and ask before you send it.",
  },
  page: {
    title: "A counter",
    html: '<title>A counter</title><style>body{font:1.25rem system-ui;padding:2rem}button{font:inherit;padding:.5em 1em}</style><h1>A counter</h1><button onclick="n.textContent=+n.textContent+1">Count</button> <output id="n">0</output>',
  },
};

/** What the one who builds does, one after the other. */
const building = [
  { name: "install_packages", input: {} },
  { name: "write_files", input: { files: [{ path: "NEWS.md", content: "# News\n\nInk has a price list now.\n" }] } },
  { name: "check", input: {} },
  { name: "submit", input: { title: "Add news", summary: "There is a page for news now. No model is connected yet." } },
];

/** What the app gave to this answer by itself: memories and skills. Undefined when it gave nothing. */
function givenTo(prompt: LanguageModelV4CallOptions["prompt"]) {
  const last = prompt.at(-1);
  const results = last?.role === "tool" ? last.content.filter((part) => part.type === "tool-result") : [];
  if (!results[0]?.toolCallId.startsWith("given-")) return undefined;
  const memory = results.find((result) => result.toolName === "recall")?.output;
  return memory?.type === "text" ? (JSON.parse(memory.value) as { memories: { text: string }[] }).memories : [];
}

/** What the app answers while no model is connected. It really looks into the files, so everything can be tried. */
export function rehearsed({ prompt: all, tools }: LanguageModelV4CallOptions): Line {
  const since = all.slice(all.findLastIndex((m) => m.role === "user"));
  if (tools?.some((t) => t.name === "submit")) {
    const next = building[since.filter((m) => m.role === "assistant").length];
    return next ? { use: [next] } : { say: "The pull request is open." };
  }
  const [top] = all;
  if (top?.role === "system" && top.content.startsWith("You read a change")) return { say: '{"ok":true,"remarks":""}' };
  // What the app gives at the beginning is not the answer of a tool that this script asked for.
  const known = givenTo(all);
  const prompt = known ? all.slice(0, -2) : all;
  const last = prompt.at(-1);
  const asked = prompt.findLast((m) => m.role === "user")?.content[0];
  const question = asked?.type === "text" ? asked.text : "";
  if (last?.role === "user" && /\be-?mail\b/i.test(question) && tools?.some((t) => t.name === "mail_me"))
    return { use: [{ name: "mail_me", input: { subject: "What you asked for", text: question } }] };
  const fact = /^remember (?:that )?(.+)/is.exec(question)?.[1];
  if (last?.role === "user" && fact && tools?.some((t) => t.name === "remember"))
    return { use: [{ name: "remember", input: { text: fact.slice(0, 500), quote: fact } }] };
  if (last?.role === "user" && known?.length && /what do you know about me/i.test(question))
    return { say: `This is what I remember:\n\n${known.map((m) => `- ${m.text}`).join("\n")}` };
  if (last?.role === "user" && /\bmake (?:it |this |that )?a skill\b/i.test(question))
    return { use: [{ name: "save_skill", input: samples.skill }] };
  if (last?.role === "user" && /\bevery (?:day|morning|week|friday)\b/i.test(question))
    return { use: [{ name: "propose_schedule", input: samples.schedule }] };
  if (last?.role === "user" && /\bask the team\b/i.test(question) && tools?.some((t) => t.name === "ask_team"))
    return { use: [{ name: "ask_team", input: samples.team }] };
  if (last?.role === "user" && /\bwork it out\b/i.test(question) && tools?.some((t) => t.name === "run_command"))
    return { use: [{ name: "run_command", input: samples.command }] };
  if (
    last?.role === "user" &&
    /\bbuild (?:me )?news\b/i.test(question) &&
    tools?.some((t) => t.name === "propose_build")
  )
    return { use: [{ name: "propose_build", input: samples.build }] };
  if (last?.role === "user" && /\bmake a plan\b/i.test(question) && tools?.some((t) => t.name === "propose_plan"))
    return { use: [{ name: "propose_plan", input: samples.plan }] };
  const made =
    last?.role === "user" && ["chart", "table", "page"].find((name) => new RegExp(`\\b${name}\\b`, "i").test(question));
  if (made && tools?.some((t) => t.name === `save_${made}`))
    return { use: [{ name: `save_${made}`, input: samples[made] }] };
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
  if (result?.type === "tool-result" && result.toolName === "propose_schedule")
    return { say: "I've prepared it. Look at it under Schedules and switch it on if it's right." };
  if (result?.type === "tool-result" && result.toolName === "run_command")
    return { say: `I've worked it out: ${(JSON.parse(text) as { output: string }).output}` };
  if (result?.type === "tool-result" && result.toolName === "propose_build")
    return { say: "I've written down what to build. Read it under Builds and start it if it's right." };
  if (result?.type === "tool-result" && result.toolName === "propose_plan")
    return { say: "I've written a plan. Read it under Plans and start it if it's right." };
  if (result?.type === "tool-result" && result.toolName === "ask_team") {
    const { results } = JSON.parse(text) as { results: { task: string; ended: string }[] };
    return { say: `The helpers are back:\n\n${results.map((r) => `- ${r.task}: ${r.ended}`).join("\n")}` };
  }
  if (result?.type === "tool-result" && result.toolName === "save_skill")
    return { say: "I've written a draft. Read it under Skills and switch it on if it's right." };
  if (result?.type === "tool-result" && result.toolName === "use_skill")
    return { say: `I'd follow these steps:\n\n${text}` };
  if (result?.type === "tool-result" && result.toolName === "remember")
    return { say: "I'll remember that. You can see and change it under Memory." };
  if (result?.type === "tool-result" && result.toolName.startsWith("save_"))
    return { say: "Here it is. No model is connected yet, so it's an example. You find it under Artifacts too." };
  if (result?.type === "tool-result" && result.toolName === named?.name)
    return { say: `The tool said: ${text || "nothing"}` };
  const [first] = sourcesIn(true, text).sources ?? [];
  const passage = first && (JSON.parse(text) as { sources: { text: string }[] }).sources[0]!.text.slice(0, 300);
  const found = first ? `This fits best in your files [${first.n}]:\n\n> ${passage!.replaceAll("\n", "\n> ")}\n\n` : "";
  return {
    // Somebody who asks for it slowly has time to stop, reload or say more.
    slow: /\bslowly\b/i.test(question) ? 80 : 15,
    say: `You wrote: “${question.slice(0, 200)}”\n\n${found}No model is connected yet, so this answer comes from a script. Put a key into \`.env\` and restart:\n\n- \`ANTHROPIC_KEY\`, \`OPENAI_KEY\` or \`OPENROUTER_KEY\`\n- or \`MODEL_URL\` and \`MODEL_NAME\` for a model on your own machine\n\nEverything else already works: this conversation is saved, and the answer **counts against your limits**.`,
  };
}
