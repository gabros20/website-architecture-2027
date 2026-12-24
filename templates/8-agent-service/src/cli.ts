// The terminal as a client. The result goes to stdout and everything else to stderr, so it fits into a pipe.
import { connect, Ended, Refusal, type Part, type Task } from "./client.ts";

const HELP = `agent ask <agent> [words]    starts a task and waits. Without words it reads stdin, and a - as the
                             last word adds stdin to them
agent watch <id>             listens to a task
agent list [state]           the newest tasks
agent say <id> <words>       more words for a task
agent yes <id> | no <id>     answers its open questions
agent stop <id>
agent agents                 who is there

AGENT_URL  where the service is (http://localhost:4409)
AGENT_KEY  your key
Ends with 0 when it is done, 1 when it failed, 2 for a wrong command, 3 when somebody has to say yes.`;

const say = (line: string) => process.stderr.write(line);
const [command, first, ...others] = process.argv.slice(2);
const words = others.join(" ");
const { AGENT_URL = "http://localhost:4409", AGENT_KEY = "development-only-key-not-for-production" } = process.env;
const gone = new AbortController();
const client = connect(AGENT_URL, AGENT_KEY, { patience: 10, signal: gone.signal });

function show(part: Part) {
  if (part.type === "text") say(part.text);
  else if (part.type === "tool") say(`\n· ${part.name} ${part.about}\n`);
  else if (part.type === "result" && !part.ok) say(`  ${part.why ?? "failed"}\n`);
  else if (part.type === "said") say(`\n> ${part.text}\n`);
  else if (part.type === "all") part.parts.forEach(show);
}

const questions = ({ id, questions: open }: Task) =>
  open
    .map(({ tool, fields }) => `\n${tool}\n${fields.map(([name, value]) => `  ${name}: ${value}`).join("\n")}`)
    .join("") + `\n\nagent yes ${id}   or   agent no ${id}\n`;

/** Shows what happens until the task is over, or somebody has to decide: nobody can do that here while the program waits.
 * A helper can ask as well, and the stream of the task above says nothing about that. So it looks there now and then. */
async function listen(id: string) {
  const events = client.events(id);
  const listenOn = () => {
    const next = events.next();
    // It breaks off when this has its answer already.
    next.catch(() => {});
    return next;
  };
  for (let next = listenOn(); ;) {
    const event = await Promise.race([next, Bun.sleep(2_000)]);
    if (event?.done) break;
    if (event) {
      next = listenOn();
      event.value.parts.forEach(show);
      if (event.value.parts.at(-1)?.type !== "end") continue;
    }
    const task = await client.task(id);
    if (!task.questions.length) continue;
    say(questions(task));
    return 3;
  }
  const task = await client.task(id);
  if (task.state !== "done") throw new Ended(task);
  say(`\n${id} · $${task.dollars.spent.toFixed(4)}\n`);
  console.log(task.result);
  return 0;
}

const line = (task: Task) => `${task.id}  ${task.state.padEnd(11)} ${task.agent.padEnd(12)} ${task.title.slice(0, 60)}`;

async function decide(id: string, yes: boolean) {
  const { questions: open } = await client.task(id);
  if (!open.length) {
    say("It asks nothing right now\n");
    return 1;
  }
  for (const { task, call } of open) await client.answer(task, call, yes);
  return listen(id);
}

async function main(): Promise<number> {
  if (command === "agents") {
    for (const { name, about, tools } of await client.agents())
      console.log(`${name.padEnd(14)}${about}${tools.length ? ` [${tools.map((t) => t.name).join(", ")}]` : ""}`);
    return 0;
  }
  if (command === "list") {
    for (const task of await client.tasks(first ? { state: first as Task["state"] } : {})) console.log(line(task));
    return 0;
  }
  if (!first) {
    say(`${HELP}\n`);
    return command === undefined || command === "help" ? 0 : 2;
  }
  if (command === "ask") {
    // Only when it is asked to: a program that starts this one may leave a pipe open and never write into it.
    const more = others.at(-1) === "-" && others.pop();
    const piped = more || (!words && !process.stdin.isTTY) ? (await Bun.stdin.text()).trim() : "";
    const text = [others.join(" "), piped].filter(Boolean).join("\n\n");
    if (text) return listen((await client.start(first, text)).id);
  }
  if (command === "watch") return listen(first);
  if (command === "say" && words) {
    await client.tell(first, words);
    return listen(first);
  }
  if (command === "yes" || command === "no") return decide(first, command === "yes");
  if (command === "stop") {
    console.log(line(await client.stop(first)));
    return 0;
  }
  say(`${HELP}\n`);
  return 2;
}

try {
  process.exitCode = await main();
} catch (error) {
  if (error instanceof Refusal || error instanceof Ended) say(`\n${error.message}\n`);
  else say(`\nThe service at ${AGENT_URL} doesn't answer: ${error instanceof Error ? error.message : ""}\n`);
  process.exitCode = 1;
} finally {
  // An open stream would keep the program alive.
  gone.abort();
}
