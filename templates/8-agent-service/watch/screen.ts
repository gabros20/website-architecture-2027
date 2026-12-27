// The computer of an agent: its picture, and the hands of a person who takes over.
import type { connect, Hand } from "../src/client.ts";

const [WIDTH, HEIGHT] = [1280, 800];
const within = (value: number, most: number) => Math.min(Math.max(Math.round(value), 0), most - 1);
const at = (id: string) => document.getElementById(id)!;
/** What the keys of a browser are called over there, when it isn't the same. */
const KEYS: Record<string, string> = {
  " ": "space",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Enter: "Return",
};

export function screenOf(client: ReturnType<typeof connect>, attempt: (work: () => Promise<unknown>) => Promise<void>) {
  const view = at("screen");
  const box = at("computer") as HTMLDetailsElement;
  const keys = at("keys") as HTMLTextAreaElement;
  const picture = at("picture") as HTMLImageElement;
  const take = at("take") as HTMLButtonElement;
  let id = "";
  let isMine = false;
  let isLooking = false;
  /** When this person took the computer. A picture that was asked for before that says nothing about it. */
  let taken = 0;

  function mine(now: boolean) {
    isMine = now;
    taken = performance.now();
    view.classList.toggle("mine", now);
    keys.disabled = !now;
    take.textContent = now ? "Give it back" : "Take over";
    if (now) keys.focus();
  }

  /** Picture after picture, as long as somebody looks. Each request waits until there is a new one. */
  async function look() {
    if (isLooking) return;
    isLooking = true;
    let seen = 0;
    const whose = id;
    const isWanted = () => box.open && !document.hidden && !!id && id === whose;
    while (isWanted()) {
      const asked = performance.now();
      const next = await client.screen(id, seen).catch(() => undefined);
      if (id !== whose) break;
      view.hidden = !next;
      at("dark").hidden = !!next;
      take.disabled = !next;
      if (!next) {
        await new Promise((done) => setTimeout(done, 2_000));
        continue;
      }
      if (next.version !== seen) {
        const old = picture.src;
        picture.src = URL.createObjectURL(next.picture);
        if (old) URL.revokeObjectURL(old);
      }
      seen = next.version;
      if (isMine && !next.isHeld && asked > taken) mine(false);
      at("held").textContent = isMine
        ? "The agent waits. After a minute without you it goes on."
        : next.isHeld
          ? "Somebody else is at it."
          : "";
    }
    isLooking = false;
    // Somebody chose another task meanwhile.
    if (box.open && !document.hidden && id && id !== whose) void look();
  }

  /** One after the other, so what somebody types arrives in its order. Letters that wait go together. */
  const waiting: Hand[] = [];
  let isSending = false;
  async function send(hand: Hand) {
    const last = waiting.at(-1);
    if (last && "type" in hand && "type" in last) last.type += hand.type;
    else waiting.push(hand);
    if (isSending) return;
    isSending = true;
    await attempt(async () => {
      for (let next = waiting.splice(0, 20); next.length; next = isMine ? waiting.splice(0, 20) : [])
        await client.use(id, next);
    });
    waiting.length = 0;
    isSending = false;
  }

  const placeOf = ({ clientX, clientY }: MouseEvent): [number, number] => {
    const { left, top, width, height } = picture.getBoundingClientRect();
    return [within(((clientX - left) / width) * WIDTH, WIDTH), within(((clientY - top) / height) * HEIGHT, HEIGHT)];
  };
  let from: [number, number] | undefined;
  picture.addEventListener("pointerdown", (event) => {
    if (!isMine || event.button !== 0) return;
    from = placeOf(event);
    picture.setPointerCapture(event.pointerId);
  });
  picture.addEventListener("pointerup", (event) => {
    if (!isMine || !from) return;
    const to = placeOf(event);
    const isDrag = Math.hypot(to[0] - from[0], to[1] - from[1]) > 6;
    void send(isDrag ? { drag: [from, to] } : { click: to });
    from = undefined;
    keys.focus();
  });
  picture.addEventListener("contextmenu", (event) => {
    if (!isMine) return;
    event.preventDefault();
    void send({ click: placeOf(event), button: "right" });
  });
  view.addEventListener(
    "wheel",
    (event) => {
      if (!isMine) return;
      event.preventDefault();
      const notches = Math.sign(event.deltaY) * Math.min(Math.ceil(Math.abs(event.deltaY) / 60), 10);
      if (notches && waiting.length < 3) void send({ scroll: notches, at: placeOf(event) });
    },
    { passive: false },
  );
  // Letters come through a field that nobody sees. So a keyboard on a phone works, and letters made of two keys.
  keys.addEventListener("input", (event) => {
    if (event.isComposing) return;
    const words = keys.value.slice(0, 5_000);
    keys.value = "";
    if (isMine && words) void send({ type: words });
  });
  keys.addEventListener("compositionend", () => keys.dispatchEvent(new InputEvent("input")));
  keys.addEventListener("keydown", (event) => {
    if (!isMine || event.isComposing) return;
    // Tab goes over there too. So this is the way out for whoever has no mouse.
    if (event.key === "Escape" && event.shiftKey) {
      take.focus();
      return;
    }
    if (["Shift", "Control", "Alt", "Meta", "Dead", "CapsLock", "Process", "Unidentified"].includes(event.key)) return;
    // The names of keys are longer than a letter, except for F1 and so on.
    const isLetter = !/^F?\w{2,}$/.test(event.key);
    const isCommand = event.ctrlKey || event.metaKey;
    // A letter comes into the field, and so does what somebody pastes.
    if (isLetter && (!isCommand || event.key.toLowerCase() === "v")) return;
    event.preventDefault();
    const held = [isCommand ? "ctrl" : "", event.altKey ? "alt" : "", event.shiftKey ? "shift" : ""].filter(Boolean);
    void send({ key: [...held, KEYS[event.key] ?? event.key].join("+") });
  });

  take.addEventListener("click", () => {
    const next = !isMine;
    void attempt(async () => {
      await client.use(id, [], !next);
      mine(next);
    });
  });
  box.addEventListener("toggle", () => void look());
  document.addEventListener("visibilitychange", () => void look());

  return {
    show(task: string) {
      if (id === task) return;
      id = task;
      box.hidden = false;
      void look();
    },
    hide() {
      if (isMine) void client.use(id, [], true).catch(() => {});
      mine(false);
      id = "";
      box.hidden = true;
      box.open = false;
      picture.removeAttribute("src");
    },
  };
}
