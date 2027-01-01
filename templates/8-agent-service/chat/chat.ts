// The chat window of a website. The page loads this file with the first click on its button, from the same address that
// answers the questions: import("/api/ai/chat.js").then((chat) => chat.open()). It knows no address, no key and no
// framework, and the site needs no build step for it.
import { connect, isOver, Refusal, type Part } from "../src/client.ts";
import { addPart } from "../src/features/chat/part.ts";
import look from "./look.css" with { type: "text" };
import { render } from "./markdown.ts";
import { wordsFor } from "./words.ts";

const KEPT = "ai-chat";
/** The conversation of this tab: its task, and what the person wrote, by the id of each question. */
interface Kept {
  id: string;
  said: [id: string, text: string][];
}

const client = connect(new URL(".", import.meta.url).href, "", { patience: 15 });
const say = wordsFor(document.documentElement.lang);

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) {
  const made: HTMLElementTagNameMap[K] = document.createElement(tag);
  Object.assign(made, props);
  return made;
}

function readKept() {
  try {
    return (JSON.parse(sessionStorage.getItem(KEPT) ?? "null") as Kept | null) ?? undefined;
  } catch {
    return undefined;
  }
}

let shown: ReturnType<typeof build> | undefined;
/** Opens the window. The conversation of this tab is still in it, also on another page of the site. */
export function open() {
  shown ??= build();
  if (shown.isOpen) return;
  shown.showModal();
  void shown.check();
}

function build() {
  const host = make("div");
  const root = host.attachShadow({ mode: "open" });
  // A sheet made here needs no exception in the security policy of the site.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(look);
  root.adoptedStyleSheets = [sheet];

  const dialog = make("dialog");
  const head = make("header");
  const title = make("h2", { id: "title", textContent: say.title });
  const close = make("button", { type: "button", textContent: say.close });
  head.append(title, close, make("p", { textContent: say.ai }));
  const log = make("div", { className: "log", tabIndex: 0 });
  // Not a "log": a screen reader would begin again with every word that comes. It hears each answer once, from `told`.
  log.setAttribute("role", "region");
  log.setAttribute("aria-label", say.title);
  const told = make("p", { className: "sr" });
  told.setAttribute("role", "status");
  const form = make("form");
  const label = make("label", { htmlFor: "words", className: "sr", textContent: say.hint });
  const words = make("textarea", {
    id: "words",
    name: "words",
    placeholder: say.hint,
    required: true,
    maxLength: 4000,
  });
  // Where the cursor is when the window opens.
  words.setAttribute("autofocus", "");
  const row = make("div");
  const again = make("button", { type: "button", className: "quiet", textContent: say.again });
  const send = make("button", { className: "main", textContent: say.send });
  row.append(again, send);
  form.append(label, words, row);
  dialog.append(head, log, told, form);
  dialog.setAttribute("aria-labelledby", "title");
  root.append(dialog);
  document.body.append(host);

  let kept = readKept();
  let heard = 0;
  let busy = false;
  /** The service has the newest question, or has refused it. Before that nothing can be stopped or deleted. */
  let begun: Promise<unknown> = Promise.resolve();
  const answers = new Map<string, { parts: Part[]; place: HTMLElement }>();

  function keep(to: Kept | undefined) {
    kept = to;
    again.hidden = !to;
    try {
      if (to) sessionStorage.setItem(KEPT, JSON.stringify(to));
      else sessionStorage.removeItem(KEPT);
    } catch {
      // A browser that keeps nothing: the conversation ends with the page.
    }
  }
  function work(on: boolean) {
    busy = on;
    send.textContent = on ? say.stop : say.send;
    log.setAttribute("aria-busy", String(on));
  }

  /** The question and an empty place for its answer. */
  function show(id: string, text: string) {
    const asked = make("p", { className: "asked" });
    asked.append(make("span", { className: "sr", textContent: `${say.you}: ` }), text);
    const place = make("div", { className: "answer" });
    log.append(asked, place);
    answers.set(id, { parts: [], place });
    draw(id);
    asked.scrollIntoView({ block: "start" });
  }

  function draw(id: string, trouble?: string) {
    const answer = answers.get(id);
    if (!answer) return;
    const { parts, place } = answer;
    const text = parts.map((part) => (part.type === "text" ? part.text : "\n\n")).join("");
    const last = parts.at(-1);
    let note = trouble;
    if (last?.type === "end")
      note = {
        limit: say.limit,
        stopped: say.stopped,
        modelDown: say.away,
        refused: say.refused,
        interrupted: say.away,
      }[last.status as "limit"];
    else if (!trouble && last?.type !== "text") {
      const reading = parts.findLast((part) => part.type === "tool")?.about;
      note = reading ? say.reads.replace("{page}", () => reading) : say.thinks;
    }
    const isLow = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    place.replaceChildren(...render(text), ...(note ? [make("p", { className: "small", textContent: note })] : []));
    if (isLow) log.scrollTop = log.scrollHeight;
  }

  /** Listens until the answer is there. After a lost connection it goes on where it was. */
  async function listen(now: Kept, id: string) {
    work(true);
    try {
      for await (const { n, turn, parts } of client.events(now.id, heard)) {
        if (kept !== now) return;
        heard = n;
        const answer = answers.get(turn);
        for (const part of parts) if (answer) addPart(answer.parts, part);
        draw(turn);
      }
    } catch (error) {
      if (kept !== now) return;
      // It was deleted after a month, or belongs to a cookie that is gone.
      if (error instanceof Refusal && error.status === 404) forget();
      else draw(id, say.away);
    }
    if (kept === now) work(false);
  }

  async function ask(text: string) {
    const id = crypto.randomUUID();
    const now: Kept = kept ?? { id, said: [] };
    kept = now;
    again.hidden = false;
    now.said.push([id, text]);
    show(id, text);
    told.textContent = say.thinks;
    work(true);
    try {
      const sent = now.id === id ? client.start("", text, { id }) : client.tell(now.id, text, { id });
      begun = sent.catch(() => {});
      await sent;
    } catch (error) {
      // For whoever builds the site. The visitor only reads that nobody answers.
      console.warn(error);
      if (kept !== now) return;
      work(false);
      now.said.pop();
      if (error instanceof Refusal && error.status === 404) forget();
      else draw(id, say.away);
      told.textContent = say.away;
      if (!now.said.length) keep(undefined);
      words.value ||= text;
      return;
    }
    if (kept !== now) return;
    keep(now);
    await listen(now, id);
    if (kept === now) told.textContent = answers.get(id)?.place.textContent ?? "";
  }

  function forget() {
    keep(undefined);
    heard = 0;
    answers.clear();
    told.textContent = "";
    log.replaceChildren();
    work(false);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (busy) {
      const now = kept;
      if (now) void begun.then(() => client.stop(now.id)).catch(() => {});
      return;
    }
    const text = words.value.trim();
    words.value = "";
    if (text) void ask(text);
  });
  words.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (!busy && !send.disabled) form.requestSubmit();
  });
  // An empty field must not keep anybody from stopping the answer.
  send.addEventListener("click", () => (form.noValidate = busy));
  close.addEventListener("click", () => dialog.close());
  again.addEventListener("click", () => {
    const old = kept;
    forget();
    words.focus();
    if (old) void begun.then(() => client.remove(old.id)).catch(() => {});
  });

  /** Somebody else may sit here by now, signed in as another person. Nothing is seen before the service knows them. */
  async function check() {
    const now = kept;
    if (!now) return;
    log.style.visibility = "hidden";
    send.disabled = true;
    const state = await client.task(now.id).then(
      (task) => task.state,
      (error: unknown) => (error instanceof Refusal && [401, 404].includes(error.status) ? "gone" : "away"),
    );
    log.style.visibility = "";
    send.disabled = false;
    if (state === "gone") forget();
    else if (!answers.size) {
      for (const [id, text] of now.said) show(id, text);
      work(state !== "away" && !isOver(state));
      await listen(now, now.said.at(-1)![0]);
    }
  }

  again.hidden = !kept;
  return {
    check,
    showModal: () => dialog.showModal(),
    get isOpen() {
      return dialog.open;
    },
  };
}
