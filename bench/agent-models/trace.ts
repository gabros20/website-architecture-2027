// bun trace.ts <group like …> [steps | full]: what the agents did, read from the database of the service. One line for
// each task, or every step of it.
import postgres from "../../templates/8-agent-service/node_modules/postgres";

const [like = "%", mode = ""] = process.argv.slice(2);
const sql = postgres(process.env.DATABASE_URL!, { max: 2 });
const cut = (value: unknown, most: number) => {
  const text = (typeof value === "string" ? value : (JSON.stringify(value) ?? "")).replace(/\s+/g, " ");
  return text.length > most ? `${text.slice(0, most)}… (${text.length})` : text;
};

interface Part {
  type: string;
  text?: string;
  toolName?: string;
  input?: unknown;
  output?: { value?: unknown };
}

const tasks = await sql`
  select t.*, th.notes from tasks t join threads th on th.id = t.id
  where coalesce(t."group", '') like ${like} order by t.created_at`;
for (const task of tasks) {
  const runs = await sql`select * from runs where thread_id = ${task.id} order by seq`;
  const ids = runs.map((run) => run.id as string);
  const used = await sql`select * from usage where about in ${sql(ids)} order by created_at`;
  const calls = await sql`select * from operations where run_id in ${sql(ids)} order by created_at`;
  const sum = (name: string) => used.reduce((all, row) => all + Number(row[name]), 0);
  const tools: Record<string, number> = {};
  for (const { tool } of calls) tools[tool as string] = (tools[tool as string] ?? 0) + 1;
  const twice = calls.length - new Set(calls.map(({ tool, input }) => tool + JSON.stringify(input))).size;
  const read = sum("fresh") + sum("cached") + sum("written");
  console.log(
    [
      task.group,
      `${task.agent}${task.parent ? " (helper)" : ""}`,
      runs.map((run) => run.status).join(","),
      `${used.length} model calls, ${read} in (${Math.round((100 * sum("cached")) / (read || 1))}% cached), ${sum("output")} out`,
      `$${(sum("cost") / 1e9).toFixed(4)}`,
      `${JSON.stringify(tools)} failed ${calls.filter((call) => call.status === "failed").length}, twice ${twice}${task.notes === null ? "" : ", NOTES"}`,
    ].join(" | "),
  );
  if (!mode) continue;
  const most = mode === "full" ? 1_500 : 260;
  for (const { seq, message } of await sql`select seq, message from entries where thread_id = ${task.id} order by seq`) {
    const { role, content } = message as { role: string; content: string | Part[] };
    for (const part of typeof content === "string" ? [{ type: "text", text: content } as Part] : content) {
      const line =
        part.type === "tool-call"
          ? `→ ${part.toolName} ${cut(part.input, most)}`
          : part.type === "tool-result"
            ? `← ${cut(part.output?.value ?? part.output, most)}`
            : part.type === "reasoning"
              ? `(thinks) ${cut(part.text, most)}`
              : cut(part.text ?? part, most * 2);
      console.log(`   ${seq} ${role}: ${line}`);
    }
  }
}
await sql.end();
