// The page of `bun run watch`, with the same client file as the terminal. No framework: it has two lists and one log.
import { connect, isOver, type AgentCard, type Part, type Question, type Task } from "../src/client.ts";
import { screenOf } from "./screen.ts";
import { talk, type Talk } from "./talk.ts";
import { addPart } from "../src/features/chat/part.ts";

const client = connect(location.origin, "", { patience: 5 });
const at = (id: string) => document.getElementById(id)!;
/** An element with text in it. Text of a model only ever gets into the page this way, never as markup. */
function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

const STATES: Record<Task["state"], [words: string, look: string]> = {
  working: ["at work", ""],
  waiting: ["waits for you", "warning"],
  away: ["waits for others", ""],
  done: ["done", "success"],
  stopped: ["stopped", "danger"],
  limit: ["at its limit", "danger"],
  modelDown: ["model is away", "danger"],
  refused: ["refused", "danger"],
  interrupted: ["broke off", "danger"],
};
const badge = (state: Task["state"]) => make("span", `badge ${STATES[state][1]}`, STATES[state][0]);
const dollars = ({ spent, guessed, most }: Task["dollars"]) =>
  `${guessed ? "≈ " : ""}$${spent.toFixed(spent < 0.1 ? 4 : 2)} of $${most}`;
const clock = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
function when(moment: string) {
  const date = new Date(moment);
  return date.toDateString() === new Date().toDateString() ? clock.format(date) : day.format(date);
}

/** Runs what a person asked for. What went wrong is a sentence at the top of the page. */
async function attempt(work: () => Promise<unknown>) {
  try {
    await work();
    at("trouble").hidden = true;
  } catch (error) {
    at("trouble").textContent = error instanceof Error ? error.message : String(error);
    at("trouble").hidden = false;
  }
}

let running = 0;
/** The same for something that a person waits for: the line at the top shows it, and its buttons can't be pressed again. */
async function wait(work: () => Promise<unknown>, ...buttons: HTMLElement[]) {
  const press = (off: boolean) => buttons.forEach((button) => ((button as HTMLButtonElement).disabled = off));
  running++;
  at("progress").hidden = false;
  press(true);
  await attempt(work);
  press(false);
  at("progress").hidden = !--running;
}

/** Keeps one element for each key, so whoever is on one with the keyboard stays there while the list changes. */
function keep<T>(list: HTMLElement, items: T[], keyOf: (item: T) => string, drawn: (item: T) => HTMLElement) {
  const old = new Map([...list.children].map((child) => [(child as HTMLElement).dataset.key, child as HTMLElement]));
  items.forEach((item, i) => {
    const key = keyOf(item);
    const text = JSON.stringify(item);
    let element = old.get(key);
    old.delete(key);
    if (element?.dataset.is !== text) {
      const next = drawn(item);
      next.dataset.key = key;
      next.dataset.is = text;
      const had = element?.contains(document.activeElement);
      element?.replaceWith(next);
      if (had) next.querySelector<HTMLElement>("a, button")?.focus();
      element = next;
    }
    if (list.children[i] !== element) list.insertBefore(element, list.children[i] ?? null);
  });
  for (const gone of old.values()) gone.remove();
}

const known = new Map<string, Task>();
/** So many the service gives at once. */
const PAGE = 100;
let isAll = false;
let chosen = "";
let agents: AgentCard[] = [];
/** The call that goes on, and the task that it is about. */
let line: { id: string; talk?: Talk } | undefined;
/** The first answer is here. Before it, "No task yet" would only be a guess. */
let isRead = false;

function question({ task, call, tool, fields }: Question) {
  const item = make("li", "card stack");
  const list = make("dl");
  for (const [name, value] of fields) {
    const field = make("div");
    field.append(make("dt", "", name), make("dd", "", value));
    list.append(field);
  }
  const buttons = make("div", "cluster");
  for (const yes of [true, false]) {
    const button = make("button", yes ? "button main" : "button", yes ? "Yes, do it" : "No");
    button.addEventListener("click", () => {
      void wait(() => client.answer(task, call, yes).finally(look), ...(buttons.children as Iterable<HTMLElement>));
    });
    buttons.append(button);
  }
  const from = known.get(task);
  const link = make("a", "small", from ? `${from.agent}: ${from.title}` : "The task");
  link.href = `#${task}`;
  item.append(make("h3", "", tool), link, list, buttons);
  return item;
}

function row(task: Task) {
  const item = make("li", task.parent && known.has(task.parent) ? "helper" : "");
  const link = make("a");
  link.href = `#${task.id}`;
  if (task.id === chosen) link.setAttribute("aria-current", "true");
  const facts = [task.agent, dollars(task.dollars), when(task.createdAt)];
  link.append(make("span", "name", task.title), badge(task.state), make("span", "small muted", facts.join(" · ")));
  item.append(link);
  return item;
}

/** The newest first, and helpers under the task that they work for. */
function inOrder(tasks: Task[]): Task[] {
  const below = Map.groupBy(tasks, ({ parent }) => (parent && known.has(parent) ? parent : ""));
  const from = (id: string): Task[] => (below.get(id) ?? []).flatMap((task) => [task, ...from(task.id)]);
  return from("");
}

function draw() {
  if (!isRead) return;
  const tasks = [...known.values()].toSorted((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  // The row has to change with the choice too.
  keep(at("tasks"), inOrder(tasks), ({ id }) => id, row);
  for (const link of at("tasks").querySelectorAll("a"))
    if (link.hash === `#${chosen}`) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  at("none").hidden = tasks.length > 0;
  const count = (...states: Task["state"][]) => tasks.filter((task) => states.includes(task.state)).length;
  const [busy, open] = [count("working", "away"), count("waiting")];
  at("sum").textContent = [
    busy ? `${busy} at work` : "Nobody at work",
    ...(open ? [`${open} waiting for you`] : []),
  ].join(", ");
  const task = known.get(chosen);
  if (!task) return;
  at("title").textContent = task.title;
  const facts = [task.agent, dollars(task.dollars), ...(task.group ? [task.group] : [])];
  at("facts").replaceChildren(badge(task.state), ...facts.map((fact) => make("span", "", fact)));
  at("stop").hidden = isOver(task.state);
  at("call").hidden = !!line || !agents.find(({ name }) => name === task.agent)?.calls;
}

/** Looks what is new. Questions have their own request: the one that waits longest may be on no page of the list. */
async function look() {
  await attempt(async () => {
    const [tasks, waiting, one] = await Promise.all([
      client.tasks(),
      client.tasks({ state: "waiting" }),
      chosen ? client.task(chosen).catch(() => undefined) : undefined,
    ]);
    isRead = true;
    for (const task of [...tasks, ...waiting]) known.set(task.id, task);
    if (one) known.set(one.id, one);
    // A task that somebody removed is missing where it would be.
    const here = new Set(tasks.map((task) => task.id));
    const from = tasks.length === PAGE ? tasks.at(-1)!.createdAt : "";
    for (const task of known.values()) if (!here.has(task.id) && task.createdAt > from) known.delete(task.id);
    at("older").hidden = isAll || tasks.length < PAGE;
    const questions = waiting.flatMap((task) => task.questions);
    at("waiting").hidden = !questions.length;
    keep(at("questions"), questions, ({ call }) => call, question);
    // A call began before its task did.
    if (line && !chosen && known.has(line.id)) location.hash = line.id;
    document.title = questions.length ? `(${questions.length}) Agents at work` : "Agents at work";
    draw();
  });
}

function show(part: Part) {
  if (part.type === "text") return make("div", "", part.text);
  if (part.type === "tool") return make("div", "tool", `${part.name} ${part.about}`);
  if (part.type === "result" && !part.ok) return make("div", "tool failed", "That didn't work");
  if (part.type === "ask") return make("div", "tool", `${part.name} waits for a yes`);
  if (part.type === "said") return make("div", "said", part.text);
  // Nothing to see, but each part keeps its place.
  const nothing = make("div");
  nothing.hidden = true;
  return nothing;
}

const screen = screenOf(client, attempt);
let leave = new AbortController();
let isListening = false;
/** Shows one task from its first event on, and goes on as long as somebody looks at it. */
async function follow(id: string) {
  leave.abort();
  leave = new AbortController();
  const { signal } = leave;
  const log = at("log");
  log.replaceChildren();
  const parts: Part[] = [];
  let turn = "";
  let from = 0;
  for await (const event of connect(location.origin, "", { signal, patience: 600 }).events(id)) {
    if (signal.aborted) return;
    // An answer to later words begins anew, and what was said before stays above it.
    if (event.turn !== turn) from = parts.length;
    turn = event.turn;
    if (event.parts.some((part) => part.type === "tool" && ["computer", "press"].includes(part.name))) screen.show(id);
    const now = parts.splice(from);
    let same = now.length - 1;
    for (const part of event.parts) {
      if (part.type === "all") same = -1;
      addPart(now, part);
    }
    parts.push(...now);
    const keepUntil = from + Math.max(same, 0);
    while (log.children.length > keepUntil) log.lastElementChild!.remove();
    log.append(...parts.slice(keepUntil).map(show));
    if (event.parts.some((part) => part.type === "end" || part.type === "ask")) void look();
  }
}

async function listen() {
  isListening = true;
  const id = chosen;
  // Whoever went on to another task has left this one on purpose.
  await attempt(async () => {
    try {
      await follow(id);
    } catch (error) {
      if (id === chosen) throw error;
    }
  });
  if (id === chosen) isListening = false;
}

function choose() {
  chosen = /^#([0-9a-f-]{36})$/.exec(location.hash)?.[1] ?? "";
  at("task").hidden = !chosen;
  at("pick").hidden = !!chosen;
  screen.hide();
  if (!chosen) leave.abort();
  else {
    at("title").textContent = "";
    at("facts").replaceChildren();
    void listen();
    at("title").focus();
  }
  draw();
  void look();
}

at("start").addEventListener("submit", (event) => {
  event.preventDefault();
  const [agent, text] = [at("agent") as HTMLSelectElement, at("text") as HTMLTextAreaElement];
  const send = at("start").querySelector("button")!;
  void wait(async () => {
    const task = await client.start(agent.value, text.value);
    known.set(task.id, task);
    text.value = "";
    (at("new") as HTMLDetailsElement).open = false;
    location.hash = task.id;
  }, send);
});
at("say").addEventListener("submit", (event) => {
  event.preventDefault();
  const words = at("words") as HTMLInputElement;
  const send = at("say").querySelector("button")!;
  void wait(async () => {
    await client.tell(chosen, words.value);
    words.value = "";
    if (!isListening) void listen();
  }, send).then(look);
});
at("stop").addEventListener("click", () => void wait(() => client.stop(chosen), at("stop")).then(look));
at("older").addEventListener(
  "click",
  () =>
    void wait(async () => {
      const last = [...known.values()].toSorted((a, b) => (a.createdAt < b.createdAt ? -1 : 1))[0]!;
      const tasks = await client.tasks({ before: last.id });
      for (const task of tasks) known.set(task.id, task);
      isAll = tasks.length < PAGE;
      at("older").hidden = isAll;
      draw();
    }, at("older")),
);
window.addEventListener("hashchange", choose);

/** One call at a time. The first words that are a request begin its task. */
async function dial(id: string, agent: string) {
  const [mute, status] = [at("mute"), at("with")];
  const mine: NonNullable<typeof line> = { id };
  line = mine;
  mute.setAttribute("aria-pressed", "false");
  status.textContent = `Calling ${agent}`;
  at("line").hidden = false;
  describe();
  draw();
  const over = () => {
    if (line !== mine) return;
    line = undefined;
    at("line").hidden = true;
    describe();
    draw();
  };
  await attempt(async () => {
    try {
      const own = await talk(
        (sdp) => client.call(id, sdp, agent),
        (state) => (state === "on" ? (status.textContent = `On the line with ${agent}`) : over()),
      );
      // Hung up before anybody answered.
      if (line === mine) mine.talk = own;
      else own.end();
    } catch (error) {
      over();
      throw error;
    }
  });
}
at("dial").addEventListener("click", () => {
  (at("new") as HTMLDetailsElement).open = false;
  location.hash = "";
  void dial(crypto.randomUUID(), (at("agent") as HTMLSelectElement).value);
});
at("call").addEventListener("click", () => void dial(chosen, known.get(chosen)!.agent));
at("mute").addEventListener("click", () => {
  const isMuted = at("mute").getAttribute("aria-pressed") !== "true";
  at("mute").setAttribute("aria-pressed", String(isMuted));
  line?.talk?.mute(isMuted);
});
at("hang-up").addEventListener("click", () => {
  const gone = line;
  if (!gone) return;
  line = undefined;
  at("line").hidden = true;
  gone.talk?.end();
  describe();
  draw();
  void attempt(() => client.hangUp(gone.id));
});

function describe() {
  const agent = agents.find(({ name }) => name === (at("agent") as HTMLSelectElement).value);
  at("about").textContent = agent?.about ?? "";
  at("dial").hidden = !!line || !agent?.calls;
}
at("agent").addEventListener("change", describe);
/** Without this list nobody can start a task or call. So it is asked for again as long as it isn't here. */
async function meet() {
  await attempt(async () => {
    const all = await client.agents();
    if (agents.length) return;
    agents = all;
    at("agent").replaceChildren(...agents.map(({ name }) => make("option", "", name)));
    describe();
    draw();
  });
}
// The first look goes first: what waits for a yes is more urgent than the list of agents.
void wait(look);
await meet();
choose();
// Without a task there is nothing to watch, so the first thing to do is open.
await attempt(async () => {
  (at("new") as HTMLDetailsElement).open = !(await client.tasks()).length;
});
// Nobody looks, nobody asks. Whoever comes back sees the newest at once.
const glance = () => {
  if (document.hidden) return;
  void look();
  if (!agents.length) void meet();
};
setInterval(glance, 2_000);
document.addEventListener("visibilitychange", glance);
