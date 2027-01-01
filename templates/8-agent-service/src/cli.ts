// The terminal as a client. The result goes to stdout and everything else to stderr, so it fits into a pipe.
import { connect, Ended, Refusal, type Event, type Part, type Task } from "./client.ts";
import { portable } from "./features/chat/ids.ts";

const HELP = `agent ask <agent> [words]    starts a task and waits. Without words it reads stdin, and a - as the
                             last word adds stdin to them
agent watch <id>             listens to a task
agent list [state]           the newest tasks
agent say <id> <words>       more words for a task
agent yes <id> <question>    answers a question, and so does no. Without one it shows what is open
agent stop <id>
agent agents                 who is there

AGENT_URL  where the service is (http://localhost:4409)
AGENT_KEY  your key
Ends with 0 when it is done, 1 when it failed, 2 for a wrong command, 3 when somebody has to say yes.`;

const say = (line: string) => process.stderr.write(line);
/** Words of a model, or of a page that it read. A terminal obeys some signs that nobody sees. */
const clean = (text: string) => text.replace(/(?![\n\t])\p{Cc}/gu, "");
const [command, first, ...others] = process.argv.slice(2);
const words = others.join(" ");
const { AGENT_URL = "http://localhost:4409", AGENT_KEY = "development-only-key-not-for-production" } = process.env;
const gone = new AbortController();
const client = connect(AGENT_URL, AGENT_KEY, { patience: 10, signal: gone.signal });

/** Shows each part once. Another server that goes on, and a flow that wakes up, first tell all there is so far. */
function shower() {
  const seen = new Set<string>();
  let [turn, told] = ["", ""];
  function show(part: Part) {
    if (part.type === "all") {
      // What was told of this answer is its beginning, or it began anew with other words.
      let rest = told;
      for (const one of part.parts) {
        if (one.type !== "text") show(one);
        else if (rest.startsWith(one.text)) rest = rest.slice(one.text.length);
        else {
          show({ type: "text", text: one.text.startsWith(rest) ? one.text.slice(rest.length) : one.text });
          rest = "";
        }
      }
      return;
    }
    if (part.type === "text") {
      told += part.text;
      say(clean(part.text));
      return;
    }
    const key = `${turn} ${part.type} ${"id" in part ? part.id : "text" in part ? part.text : ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (part.type === "tool") say(clean(`\n· ${part.name} ${part.about}\n`));
    else if (part.type === "result" && !part.ok) say(`  ${part.why ?? "failed"}\n`);
    else if (part.type === "said") say(clean(`\n> ${part.text}\n`));
  }
  return (event: Event) => {
    if (event.turn !== turn) [turn, told] = [event.turn, ""];
    event.parts.forEach(show);
  };
}

/** Two helpers can give their questions the same number, and some models write signs that a terminal would run. */
const nameOf = ({ task, call }: Task["questions"][number]) => `${task}/${portable(call)}`;

const questions = ({ id, questions: open }: Task) =>
  open
    .map(
      ({ tool, fields, ...asks }) =>
        `\n${tool}\n${fields.map(([name, value]) => `  ${name}: ${value}`).join("\n")}\n\nagent yes ${id} ${nameOf({ tool, fields, ...asks })}\n`,
    )
    .join("");

/** Shows what happens until the task is over, or somebody has to decide: nobody can do that here while the program waits.
 * A helper can ask as well, and the stream of the task above says nothing about that. So it looks there now and then. */
async function listen(id: string) {
  const show = shower();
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
      show(event.value);
      if (event.value.parts.at(-1)?.type !== "end") continue;
    }
    const task = await client.task(id);
    if (!task.questions.length) continue;
    say(questions(task));
    return 3;
  }
  const task = await client.task(id);
  if (task.state !== "done") throw new Ended(task);
  say(`\n${id} · ${task.dollars.guessed ? "≈ " : ""}$${task.dollars.spent.toFixed(4)}\n`);
  console.log(process.stdout.isTTY ? clean(task.result ?? "") : task.result);
  return 0;
}

const line = (task: Task) =>
  `${task.id}  ${task.state.padEnd(11)} ${task.agent.padEnd(12)} ${clean(task.title.slice(0, 60))}`;

/** Only for questions that are named: another one may have come since somebody looked. */
async function decide(id: string, names: string[], yes: boolean) {
  const task = await client.task(id);
  const { questions: open } = task;
  if (!open.length) {
    say("It asks nothing right now\n");
    return 1;
  }
  const meant = open.filter((question) => names.includes(nameOf(question)));
  if (!meant.length) {
    say(questions(task));
    return 3;
  }
  for (const { task: asks, call } of meant) await client.answer(asks, call, yes);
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
  if (command === "yes" || command === "no") return decide(first, others, command === "yes");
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
