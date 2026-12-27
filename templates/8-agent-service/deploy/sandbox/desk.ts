/**
 * The screen of a sandbox, with its mouse and its keyboard. It runs inside the box and answers nobody but the runner.
 *
 * It tells in words what is on the screen: programs describe themselves for people who can't see, and any model can
 * read that. A picture is for whatever says nothing about itself, and for a person who watches.
 *
 * It talks to the screen directly, without a program for each click. And it waits until the screen is still, not for a
 * time that somebody guessed.
 */
import { CString, dlopen, FFIType as T, JSCallback, ptr, read, toArrayBuffer, type Pointer } from "bun:ffi";

/** An address in memory, as the libraries give it. */
type At = Pointer | bigint;
const [PORT, WIDTH, HEIGHT] = [7070, 1280, 800];
const { PROXY = "", HOME = "/box/home" } = process.env;
const BUS = "unix:path=/tmp/desk-bus";
const place = {
  ...process.env,
  DISPLAY: ":1",
  DBUS_SESSION_BUS_ADDRESS: BUS,
  GTK_MODULES: "gail:atk-bridge",
  QT_ACCESSIBILITY: "1",
  ACCESSIBILITY_ENABLED: "1",
};
const launch = (command: string[], quiet = true) =>
  Bun.spawn(command, { env: place, cwd: "/box/work", stdio: ["ignore", "ignore", quiet ? "ignore" : "inherit"] });

// Whatever a desk before this one left.
Bun.spawnSync([
  "sh",
  "-c",
  "pkill -9 Xvfb; rm -f /tmp/.X1-lock /tmp/.X11-unix/X1 /tmp/desk-bus; mkdir -p /tmp/.X11-unix",
]);
launch(["Xvfb", ":1", "-screen", "0", `${WIDTH}x${HEIGHT}x24`, "-nolisten", "tcp"], false);
launch(["dbus-daemon", "--session", `--address=${BUS}`, "--nofork"], false);
const isThere = (path: string) => Bun.spawnSync(["test", "-S", path]).exitCode === 0;
for (let i = 0; i < 200 && !(isThere("/tmp/.X11-unix/X1") && isThere("/tmp/desk-bus")); i++) await Bun.sleep(25);
launch(["openbox"]);
launch(["/usr/libexec/at-spi-bus-launcher", "--launch-immediately"]);
Bun.spawnSync(
  "gdbus call --session --dest org.a11y.Bus --object-path /org/a11y/bus --method org.freedesktop.DBus.Properties.Set org.a11y.Status IsEnabled <true>".split(
    " ",
  ),
  { env: place },
);
Bun.spawnSync(["xsetroot", "-solid", "#5b6470"], { env: place });
// The libraries below read them from this program itself.
const { p, i32, u32, u64, i64 } = { p: T.ptr, i32: T.i32, u32: T.u32, u64: T.u64, i64: T.i64 } as const;
const libc = dlopen("libc.musl-" + (process.arch === "arm64" ? "aarch64" : "x86_64") + ".so.1", {
  setenv: { args: [p, p, i32], returns: i32 },
}).symbols;
const c = (text: string) => Buffer.from(`${text}\0`);
libc.setenv(c("DBUS_SESSION_BUS_ADDRESS"), c(BUS), 1);
libc.setenv(c("DISPLAY"), c(":1"), 1);

const X = dlopen("libX11.so.6", {
  XOpenDisplay: { args: [p], returns: p },
  XDefaultRootWindow: { args: [p], returns: u64 },
  XSync: { args: [p, i32], returns: i32 },
  XFree: { args: [p], returns: i32 },
  XPending: { args: [p], returns: i32 },
  XNextEvent: { args: [p, p], returns: i32 },
  XGetImage: { args: [p, u64, i32, i32, u32, u32, u64, i32], returns: p },
  XDestroyImage: { args: [p], returns: i32 },
  XStringToKeysym: { args: [p], returns: u64 },
  XKeysymToKeycode: { args: [p, u64], returns: T.u8 },
  XkbKeycodeToKeysym: { args: [p, T.u8, i32, i32], returns: u64 },
  XChangeKeyboardMapping: { args: [p, i32, i32, p, i32], returns: i32 },
  XInternAtom: { args: [p, p, i32], returns: u64 },
  XGetWindowProperty: { args: [p, u64, u64, i64, i64, i32, u64, p, p, p, p, p], returns: i32 },
  XSendEvent: { args: [p, u64, i32, i64, p], returns: i32 },
  XSetErrorHandler: { args: [p], returns: p },
}).symbols;
const Test = dlopen("libXtst.so.6", {
  XTestFakeMotionEvent: { args: [p, i32, i32, i32, u64], returns: i32 },
  XTestFakeButtonEvent: { args: [p, u32, i32, u64], returns: i32 },
  XTestFakeKeyEvent: { args: [p, u32, i32, u64], returns: i32 },
}).symbols;
const Damage = dlopen("libXdamage.so.1", {
  XDamageQueryExtension: { args: [p, p, p], returns: i32 },
  XDamageCreate: { args: [p, u64, i32], returns: u64 },
  XDamageSubtract: { args: [p, u64, u64, u64], returns: T.void },
}).symbols;
const Jpeg = dlopen("libturbojpeg.so.0", {
  tjInitCompress: { args: [], returns: p },
  tjCompress2: { args: [p, p, i32, i32, i32, i32, p, p, i32, i32, i32], returns: i32 },
  tjFree: { args: [p], returns: T.void },
}).symbols;
const Words = dlopen("libatspi.so.0", {
  atspi_init: { args: [], returns: i32 },
  atspi_set_timeout: { args: [i32, i32], returns: T.void },
  atspi_get_desktop: { args: [i32], returns: p },
  atspi_accessible_clear_cache: { args: [p], returns: T.void },
  atspi_accessible_get_child_count: { args: [p, p], returns: i32 },
  atspi_accessible_get_child_at_index: { args: [p, i32, p], returns: p },
  atspi_accessible_get_name: { args: [p, p], returns: p },
  atspi_accessible_get_role_name: { args: [p, p], returns: p },
  atspi_accessible_get_component_iface: { args: [p], returns: p },
  atspi_component_get_extents: { args: [p, i32, p], returns: p },
  atspi_accessible_get_text_iface: { args: [p], returns: p },
  atspi_text_get_text: { args: [p, i32, i32, p], returns: p },
  atspi_text_get_character_count: { args: [p, p], returns: i32 },
  atspi_accessible_get_state_set: { args: [p], returns: p },
  atspi_state_set_contains: { args: [p, i32], returns: i32 },
}).symbols;
const Glib = dlopen("libgobject-2.0.so.0", { g_object_unref: { args: [p], returns: T.void } }).symbols;
const Main = dlopen("libglib-2.0.so.0", {
  g_free: { args: [p], returns: T.void },
  g_main_context_iteration: { args: [p, i32], returns: i32 },
}).symbols;

const screen = X.XOpenDisplay(null)!;
const root = X.XDefaultRootWindow(screen);
const one = () => new BigUint64Array(1);
const [firstEvent, firstError] = [one(), one()];
Damage.XDamageQueryExtension(screen, ptr(firstEvent), ptr(firstError));
const damage = Damage.XDamageCreate(screen, root, 3);
const jpeg = Jpeg.tjInitCompress();
Words.atspi_init();
// A program that hangs must not hold up the rest.
Words.atspi_set_timeout(300, 1_000);

// ---- What has changed ----
const event = new Uint8Array(192);
/** Counts up with every change on the screen. */
let version = 1;
let changedAt = 0;
function tick() {
  let isNew = false;
  while (X.XPending(screen)) {
    X.XNextEvent(screen, ptr(event));
    isNew ||= event[0] === Number(firstEvent[0]);
  }
  if (!isNew) return;
  Damage.XDamageSubtract(screen, damage, 0n, 0n);
  X.XSync(screen, 0);
  version++;
  changedAt = performance.now();
}
setInterval(tick, 15);

/** Waits until nothing has moved for a moment. What never comes to rest, like a video, gets two seconds. */
async function settle(since: number, quiet = 90, none = 250, most = 2_000) {
  for (;;) {
    tick();
    const now = performance.now();
    if (changedAt > since ? now - changedAt > quiet : now - since > none) return;
    if (now - since > most) return;
    await Bun.sleep(5);
  }
}

/** The words of a program come after its picture, in a browser up to half a second, and after a scroll in more than
 * one go. `still` is how long they have to stay the same. */
async function catchUp(before: string[], still = 0) {
  let [last, since] = [before.join("\n"), 0];
  for (const until = Date.now() + 700 + still; Date.now() < until; await Bun.sleep(40)) {
    const words = look().lines.join("\n");
    if (words !== last) [last, since] = [words, Date.now()];
    if (since && Date.now() - since >= still) return;
  }
}

// ---- The picture ----
let shown = { version: 0, bytes: new Uint8Array() };
function picture() {
  tick();
  if (shown.version === version) return shown;
  const image = X.XGetImage(screen, root, 0, 0, WIDTH, HEIGHT, 0xffffffffn, 2)!;
  const [at, size] = [one(), one()];
  // The fields of an XImage: its dots at byte 16, the length of a line at 44. 3 is BGRX, 2048 the fast way.
  Jpeg.tjCompress2(jpeg, read.ptr(image, 16), WIDTH, read.i32(image, 44), HEIGHT, 3, ptr(at), ptr(size), 2, 78, 2048);
  const bytes = new Uint8Array(toArrayBuffer(Number(at[0]), 0, Number(size[0])).slice(0));
  Jpeg.tjFree(at[0]!);
  X.XDestroyImage(image);
  return (shown = { version, bytes });
}

// ---- Windows ----
const atom = (name: string) => X.XInternAtom(screen, c(name), 0);
const [ALL, FRONT, NAME] = [atom("_NET_CLIENT_LIST"), atom("_NET_ACTIVE_WINDOW"), atom("_NET_WM_NAME")];
const OLD_NAME = atom("WM_NAME");
// A window that closes while we ask for its name is no reason to end, and that is what the library would do.
// It has a name, because what nobody holds is cleaned away, and then the library would call into nothing.
const ignore = new JSCallback(() => 0, { args: [p, p], returns: i32 });
X.XSetErrorHandler(ignore.ptr);
function property(window: bigint, name: bigint) {
  const out = Array.from({ length: 5 }, one) as [
    BigUint64Array,
    BigUint64Array,
    BigUint64Array,
    BigUint64Array,
    BigUint64Array,
  ];
  const failed = X.XGetWindowProperty(
    screen,
    window,
    name,
    0,
    1_000,
    0,
    0,
    ptr(out[0]),
    ptr(out[1]),
    ptr(out[2]),
    ptr(out[3]),
    ptr(out[4]),
  );
  const at = Number(out[4][0]) as At;
  if (failed || !at) return undefined;
  const size = Number(out[2][0]) * (out[1][0]! % 256n === 32n ? 8 : 1);
  const bytes = Buffer.from(size ? toArrayBuffer(at, 0, size).slice(0) : new ArrayBuffer(0));
  X.XFree(at);
  return bytes;
}
const numbers = (bytes?: Buffer) =>
  Array.from({ length: (bytes?.length ?? 0) / 8 }, (_, i) => bytes!.readBigUInt64LE(i * 8));
const titleOf = (window: bigint) => (property(window, NAME) ?? property(window, OLD_NAME))?.toString() ?? "";
const windows = () => numbers(property(root, ALL)).map((id) => ({ id, title: titleOf(id) }));
const front = () => numbers(property(root, FRONT))[0] ?? 0n;
function toFront(id: bigint) {
  const message = Buffer.alloc(192);
  message.writeInt32LE(33, 0);
  message.writeBigUInt64LE(id, 32);
  message.writeBigUInt64LE(FRONT, 40);
  message.writeInt32LE(32, 48);
  message.writeBigUInt64LE(2n, 56);
  X.XSendEvent(screen, root, 0, 0x180000, ptr(message));
  X.XSync(screen, 0);
}

// ---- The screen in words ----
type Box = [x: number, y: number, width: number, height: number];
interface Item {
  id: number;
  role: string;
  name: string;
  box: Box;
  node: At;
  line: string;
}
const raw = (at: At | null) => {
  if (!at) return "";
  const words = new CString(at);
  Main.g_free(at);
  return words;
};
const text = (at: At | null) =>
  raw(at)
    .replace(/[\s\u2028\u2029\ufffc]+/g, " ")
    .trim();
/** Their numbers in the list that the library keeps. */
const STATE = {
  active: 1,
  busy: 3,
  checked: 4,
  editable: 7,
  expanded: 10,
  focused: 12,
  pressed: 20,
  selected: 23,
  enabled: 24,
  showing: 25,
};
type State = keyof typeof STATE;
function statesOf(node: At) {
  const set = Words.atspi_accessible_get_state_set(node);
  const all = new Set(
    (Object.keys(STATE) as State[]).filter((name) => set && Words.atspi_state_set_contains(set, STATE[name])),
  );
  if (set) Glib.g_object_unref(set);
  return all;
}
/** Where it is, also when that is beside the screen. */
function placeOf(node: At): Box | undefined {
  const part = Words.atspi_accessible_get_component_iface(node);
  if (!part) return undefined;
  const at = Words.atspi_component_get_extents(part, 0, null);
  Glib.g_object_unref(part);
  if (!at) return undefined;
  const box: Box = [read.i32(at, 0), read.i32(at, 4), read.i32(at, 8), read.i32(at, 12)];
  Main.g_free(at);
  return box[2] > 1 && box[3] > 1 ? box : undefined;
}
const isOnScreen = ([x, y, width, height]: Box) => x < WIDTH && y < HEIGHT && x + width > 0 && y + height > 0;
function boxOf(node: At) {
  const box = placeOf(node);
  return box && isOnScreen(box) ? box : undefined;
}
/**
 * Whether something in it may be on the screen though it isn't itself. The frame of many pages is only as tall as the
 * window, and what stands in it flows out: after scrolling the frame is above the screen and the words are on it. The
 * same goes for slides beside each other. So it looks where the last things in it end, and in those once more.
 */
function reaches(node: At) {
  const first = placeOf(node);
  if (!first) return false;
  let [left, top, right, bottom] = [first[0], first[1], first[0] + first[2], first[1] + first[3]];
  for (let deep = 0, at = node; deep < 5; deep++) {
    const count = Words.atspi_accessible_get_child_count(at, null);
    let last: At | undefined;
    for (let i = count - 1; i >= Math.max(0, count - 4); i--) {
      const child = Words.atspi_accessible_get_child_at_index(at, i, null);
      if (!child) continue;
      held.push(child);
      const box = placeOf(child);
      if (!box) continue;
      last ??= child;
      [left, top] = [Math.min(left, box[0]), Math.min(top, box[1])];
      [right, bottom] = [Math.max(right, box[0] + box[2]), Math.max(bottom, box[1] + box[3])];
    }
    if (isOnScreen([left, top, right - left, bottom - top])) return true;
    if (!last) return false;
    at = last;
  }
  return false;
}
function written(node: At, role: string) {
  const part = Words.atspi_accessible_get_text_iface(node);
  if (!part) return "";
  const size = Words.atspi_text_get_character_count(part, null);
  const isTerminal = role === "terminal";
  // Of a terminal its end, with its lines.
  const at =
    size > 0
      ? Words.atspi_text_get_text(
          part,
          isTerminal ? Math.max(0, size - 3_000) : 0,
          isTerminal ? size : Math.min(size, 400),
          null,
        )
      : null;
  Glib.g_object_unref(part);
  if (isTerminal) return `\n${raw(at).trimEnd()}\n`;
  const words = text(at);
  return size > 400 ? `${words} …` : words;
}
/** What somebody can use. Nothing inside them is told again. */
const PRESS =
  /^(push |toggle |radio |menu )?button$|^(check |radio )?menu item$|^(check box|link|page tab|list item|tree item|table cell|icon|slider|spin button|switch)$/;
const WRITE = /^(entry|text|password text|combo box|terminal|search box|document text)$/;
const READ = /^(label|static|heading|paragraph|status bar|alert|notification|tool ?tip|caption|image|progress bar)$/;
/** What can hardly be taken back, in the words that stand on it. */
const RISKY =
  /(^|[^\p{L}])(buy|pay|purchase|order|checkout|send|submit|post|publish|share|delete|remove|erase|transfer|withdraw|confirm|accept|agree|sign up|subscribe|unsubscribe|book now|reserve|megrendel|rendelés|fizet|vásárl|küld|elküld|beküld|közzétesz|megoszt|töröl|törlés|utal|megerősít|elfogad|feliratkoz|foglal)/iu;

const known = new Map<string, number>();
let items = new Map<number, Item>();
let held: At[] = [];
const MOST = 250;
/** The longest words in one line. A paragraph without a link is one. */
const LONG = 2_000;
const cut = (words: string) => (words.length > LONG ? `${words.slice(0, LONG).trimEnd()} …` : words);

function look() {
  while (Main.g_main_context_iteration(null, 0));
  const before = held;
  held = [];
  const fresh = new Map<number, Item>();
  const lines: string[] = [];
  const until = performance.now() + 900;
  let isBusy = false;
  let left = 0;
  const seen = new Map<string, number>();
  function walk(node: At, path: string, above: string, isPage = false) {
    const count = Words.atspi_accessible_get_child_count(node, null);
    for (let i = 0; i < Math.min(count, 400); i++) {
      if (performance.now() > until) {
        left++;
        return;
      }
      const child = Words.atspi_accessible_get_child_at_index(node, i, null);
      if (!child) continue;
      held.push(child);
      const states = statesOf(child);
      const role = text(Words.atspi_accessible_get_role_name(child, null));
      // Where it is, without the names around it: a page that gets another title is still the same page. What can't be
      // seen counts too, so a number stays when the page scrolls.
      const nth = (what: string) => seen.set(what, (seen.get(what) ?? 0) + 1).get(what)!;
      const spot = `${path}/${role}${nth(`${path}/${role}`)}`;
      if (!states.has("showing")) {
        // Only what frames others, in a page. A paragraph above the screen has nothing on it.
        if (isPage && !READ.test(role) && !PRESS.test(role) && !WRITE.test(role) && reaches(child))
          walk(child, spot, above, true);
        continue;
      }
      const name = text(Words.atspi_accessible_get_name(child, null));
      if (states.has("busy") && role.startsWith("document")) isBusy = true;
      const isWritten = WRITE.test(role) && (role !== "text" || states.has("editable"));
      const isUsed = isWritten || PRESS.test(role) || (role === "menu" && !!name);
      const box = isUsed || READ.test(role) ? boxOf(child) : undefined;
      const key = `${path}/${role}:${name}${nth(`${path}/${role}:${name}`)}`;
      if (box && isUsed && (name || isWritten || role.endsWith("button"))) {
        if (lines.length >= MOST) left++;
        else {
          const id = known.get(key) ?? known.set(key, known.size + 1).size;
          const more = (["focused", "checked", "selected", "pressed", "expanded"] as const).filter((state) =>
            states.has(state),
          );
          if (!states.has("enabled")) more.push("switched off" as never);
          const value = isWritten && role !== "password text" ? written(child, role) : "";
          const line = `[${id}] ${role}${name ? ` "${name.slice(0, 160)}"` : ""}${value && value !== name ? ` = "${value}"` : ""}${more.length ? ` (${more.join(", ")})` : ""}`;
          fresh.set(id, { id, role, name, box, node: child, line });
          // The words beside a field are its name, and stand there already.
          if (lines.at(-1) === name) lines.pop();
          lines.push(line);
        }
        // A menu that is open has its lines inside, a combo box too.
        if (role !== "menu" && role !== "combo box" && role !== "document text") continue;
      } else if (box && name && !above.includes(name)) {
        if (lines.length >= MOST) left++;
        else lines.push(role === "heading" ? `# ${cut(name)}` : cut(name));
      }
      walk(child, spot, name || above, isPage || role.startsWith("document"));
    }
  }
  const desktop = Words.atspi_get_desktop(0)!;
  Words.atspi_accessible_clear_cache(desktop);
  for (let a = 0; a < Words.atspi_accessible_get_child_count(desktop, null); a++) {
    const app = Words.atspi_accessible_get_child_at_index(desktop, a, null);
    if (!app) continue;
    held.push(app);
    for (let w = 0; w < Words.atspi_accessible_get_child_count(app, null); w++) {
      const window = Words.atspi_accessible_get_child_at_index(app, w, null);
      if (!window) continue;
      held.push(window);
      const states = statesOf(window);
      const role = text(Words.atspi_accessible_get_role_name(window, null));
      // Whatever lies behind the window in front can't be clicked. A menu is a window without a title.
      if (states.has("active") || (role === "window" && states.has("showing"))) walk(window, `${a}/${role}`, "");
    }
  }
  items = fresh;
  for (const node of before) Glib.g_object_unref(node);
  return { lines, isBusy, left };
}

let told: { window: bigint; lines: string[] } | undefined;
/** Everything, or only what is new since the last time, when that is much shorter. */
async function tell(whole: boolean, isMoved: boolean) {
  if (isMoved && told?.window === front()) await catchUp(told.lines);
  let now = look();
  // A page that still loads looks empty, and whoever is fast would try again.
  for (const until = Date.now() + 8_000; now.isBusy && Date.now() < until;) {
    await Bun.sleep(150);
    now = look();
  }
  const window = front();
  const all = windows();
  const title = all.find(({ id }) => id === window)?.title;
  const others = all.filter(({ id }) => id !== window).map(({ title: name }) => `"${name}"`);
  const head = `${title === undefined ? "No window is open." : `Window "${title}".`}${others.length ? ` Behind it: ${others.join(", ")}.` : ""}${now.isBusy ? " It is still loading." : ""}`;
  const last = whole || told?.window !== window ? undefined : new Set(told.lines);
  const lines = now.lines;
  const fresh = last && lines.filter((line) => !last.has(line));
  const isShort = !!fresh && fresh.length < lines.length * 0.6;
  const here = new Set(lines);
  const gone = isShort ? told!.lines.filter((line) => !here.has(line)) : [];
  told = { window, lines };
  if (title !== undefined && !lines.length)
    return `${head}\nThis program doesn't say what it shows. Ask about the picture.`;
  if (!isShort)
    return [head, ...lines, ...(now.left ? ["There is more. Scroll, or ask about the picture."] : [])].join("\n");
  if (!fresh.length && !gone.length) return `${head}\nNothing else has changed.`;
  const ids = gone.flatMap((line) => /^\[(\d+)\]/.exec(line)?.[1] ?? []).filter((id) => !items.has(Number(id)));
  return [
    head,
    ...(fresh.length ? ["New or different:", ...fresh] : []),
    ...(ids.length ? [`Gone: ${ids.join(", ")}`] : []),
  ].join("\n");
}

// ---- Mouse and keyboard ----
const move = (x: number, y: number) => Test.XTestFakeMotionEvent(screen, -1, Math.round(x), Math.round(y), 0n);
const button = (which: number, isDown: boolean) => Test.XTestFakeButtonEvent(screen, which, isDown ? 1 : 0, 0n);
const press = (code: number, isDown: boolean) => Test.XTestFakeKeyEvent(screen, code, isDown ? 1 : 0, 0n);
const symbol = (name: string) => X.XStringToKeysym(c(name));
const codeOf = (sym: bigint) => X.XKeysymToKeycode(screen, sym);
const SHIFT = codeOf(symbol("Shift_L"));
const spare = Array.from({ length: 248 }, (_, i) => i + 8).filter((code) => !X.XkbKeycodeToKeysym(screen, code, 0, 0));
const lent = new Map<bigint, number>();
let next = 0;
const symOf = (char: string) => {
  const code = char.codePointAt(0)!;
  if (char === "\n") return symbol("Return");
  if (char === "\t") return symbol("Tab");
  return BigInt(code < 0x100 ? code : 0x1000000 + code);
};
/** A letter that this keyboard hasn't got borrows a key that nobody uses. */
function lend(sym: bigint) {
  if (codeOf(sym) || lent.has(sym)) return false;
  const code = spare[next++ % spare.length]!;
  for (const [old, its] of lent) if (its === code) lent.delete(old);
  X.XChangeKeyboardMapping(screen, code, 2, ptr(new BigUint64Array([sym, sym])), 1);
  lent.set(sym, code);
  return true;
}
async function type(words: string, isCareful: boolean) {
  const letters = Array.from(words.replaceAll("\r\n", "\n"));
  for (let i = 0; i < letters.length; i += 40) {
    const part = letters.slice(i, i + 40);
    if (part.map((letter) => lend(symOf(letter))).some(Boolean)) {
      X.XSync(screen, 0);
      // Programs hear of the new key a moment later.
      await Bun.sleep(60);
    }
    for (const letter of part) {
      const sym = symOf(letter);
      const code = lent.get(sym) ?? codeOf(sym);
      // With Shift a new line is only that. Without it, many programs send.
      const isShifted =
        (letter === "\n" && isCareful) ||
        (!lent.has(sym) &&
          X.XkbKeycodeToKeysym(screen, code, 0, 0) !== sym &&
          X.XkbKeycodeToKeysym(screen, code, 0, 1) === sym);
      if (isShifted) press(SHIFT, true);
      press(code, true);
      press(code, false);
      if (isShifted) press(SHIFT, false);
    }
    X.XSync(screen, 0);
    await Bun.sleep(8);
  }
}
const KEYS: Record<string, string> = {
  ctrl: "Control_L",
  control: "Control_L",
  cmd: "Control_L",
  shift: "Shift_L",
  alt: "Alt_L",
  super: "Super_L",
  enter: "Return",
  return: "Return",
  esc: "Escape",
  escape: "Escape",
  tab: "Tab",
  space: "space",
  backspace: "BackSpace",
  delete: "Delete",
  insert: "Insert",
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
  home: "Home",
  end: "End",
  pageup: "Prior",
  pagedown: "Next",
};
function chord(keys: string) {
  const codes = (keys === "+" ? ["+"] : keys.split("+")).map((key) => {
    const name = KEYS[key.toLowerCase().replace(/[ _]/g, "")] ?? (/^f\d+$/i.test(key) ? key.toUpperCase() : key);
    const sym = Array.from(name).length === 1 ? symOf(name.toLowerCase()) : symbol(name);
    const code = sym ? codeOf(sym) : 0;
    if (!code) throw new Problem(`There is no key "${key}". Write it like ctrl+s, Return, Page_Down, F5`);
    return code;
  });
  for (const code of codes) press(code, true);
  for (const code of codes.toReversed()) press(code, false);
}

// ---- Steps ----
class Problem extends Error {}
type Point = [x: number, y: number];
type Where = number | Point;
interface Step {
  click?: Where;
  times?: number;
  button?: "right" | "middle";
  type?: string;
  into?: Where;
  key?: string;
  scroll?: number;
  at?: Where;
  drag?: [from: Where, to: Where];
  open?: string;
  window?: string;
  wait?: string;
  /** Only from `press`, after a person said yes: what has to stand on the button. */
  says?: string;
}
const inside = ([x, y]: Point, [left, top, width, height]: Box) =>
  x >= left && y >= top && x < left + width && y < top + height;
const under = (point: Point) =>
  [...items.values()]
    .filter(({ box }) => inside(point, box))
    .sort((a, b) => a.box[2] * a.box[3] - b.box[2] * b.box[3])[0];

/** The middle of what can be seen of it. */
const middle = (from: number, size: number, most: number) => (Math.max(from, 0) + Math.min(from + size, most)) / 2;
/** Where it is right now, because a page may have moved since. */
function find(where: Where): { point: Point; item: Item | undefined } {
  if (typeof where !== "number") {
    if (!inside(where, [0, 0, WIDTH, HEIGHT])) throw new Problem(`The screen has ${WIDTH} × ${HEIGHT} dots`);
    return { point: where, item: under(where) };
  }
  const item = items.get(where);
  if (!item) throw new Problem(`There is no ${where} on the screen`);
  Words.atspi_accessible_clear_cache(item.node);
  const box = statesOf(item.node).has("showing") ? boxOf(item.node) : undefined;
  if (!box) throw new Problem(`${where} is gone, or not to be seen any more`);
  const [x, y, width, height] = box;
  return { point: [middle(x, width, WIDTH), middle(y, height, HEIGHT)], item };
}
const isRisky = (item?: Item) => !!item && PRESS.test(item.role) && RISKY.test(item.name);
const ask = (item: Item) =>
  new Problem(
    `"${item.name}" may be something that nobody can take back. Use press with element ${item.id}, and a person decides`,
  );

function openIt(what: string) {
  const isPage = /^(https?|file):|^about:/.test(what);
  if (!isPage) return launch(["sh", "-c", `exec ${what}`]);
  return launch([
    "chromium",
    "--no-sandbox",
    "--test-type",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--disable-sync",
    "--password-store=basic",
    "--force-renderer-accessibility",
    "--disable-smooth-scrolling",
    `--user-data-dir=${HOME}/.browser`,
    `--window-size=${WIDTH},${HEIGHT}`,
    "--start-maximized",
    ...(PROXY ? [`--proxy-server=${PROXY}`] : []),
    what,
  ]);
}

/** Does one step and says what it was. */
async function act(step: Step, isCareful: boolean): Promise<string> {
  const before = performance.now();
  if (step.click !== undefined) {
    const { point, item } = find(step.click);
    if (step.says !== undefined) {
      if (item?.name !== step.says) throw new Problem(`There stands "${item?.name ?? ""}" and not "${step.says}"`);
    } else if (isCareful && isRisky(item)) throw ask(item!);
    move(...point);
    const which = step.button === "right" ? 3 : step.button === "middle" ? 2 : 1;
    for (let i = 0; i < (step.times ?? 1); i++) for (const isDown of [true, false]) button(which, isDown);
    X.XSync(screen, 0);
    await settle(before);
    return `clicked ${item ? `${item.role} "${item.name}"` : point.join(", ")}`;
  }
  if (step.type !== undefined) {
    if (step.into !== undefined) {
      const { point, item } = find(step.into);
      if (isCareful && isRisky(item)) throw ask(item!);
      move(...point);
      for (const isDown of [true, false]) button(1, isDown);
      X.XSync(screen, 0);
      await Bun.sleep(40);
      // What stood there goes. In a long text that would be the work of somebody.
      if (item && item.role !== "terminal" && item.role !== "document text") chord("ctrl+a");
    }
    await type(step.type, isCareful);
    await settle(before);
    return `typed ${Array.from(step.type).length} letters`;
  }
  if (step.key !== undefined) {
    if (isCareful && /(^|\+)(return|enter|space)$/i.test(step.key) && !/shift/i.test(step.key)) {
      look();
      const here = [...items.values()].find(({ line }) => /\((.*, )?focused/.test(line));
      const risk = isRisky(here) ? here : /space$/i.test(step.key) ? undefined : [...items.values()].find(isRisky);
      if (risk) throw ask(risk);
    }
    chord(step.key);
    X.XSync(screen, 0);
    await settle(before);
    return `pressed ${step.key}`;
  }
  if (step.scroll !== undefined) {
    const { lines } = look();
    move(...(step.at === undefined ? ([WIDTH / 2, HEIGHT / 2] as Point) : find(step.at).point));
    const which = step.scroll > 0 ? 5 : 4;
    for (let i = 0; i < Math.min(Math.abs(step.scroll), 50); i++)
      for (const isDown of [true, false]) button(which, isDown);
    X.XSync(screen, 0);
    await settle(before);
    if (changedAt > before) await catchUp(lines, 400);
    return `scrolled ${step.scroll}`;
  }
  if (step.drag) {
    const [from, to] = step.drag.map((where) => find(where).point) as [Point, Point];
    move(...from);
    button(1, true);
    for (let i = 1; i <= 12; i++) {
      move(from[0] + ((to[0] - from[0]) * i) / 12, from[1] + ((to[1] - from[1]) * i) / 12);
      X.XSync(screen, 0);
      await Bun.sleep(12);
    }
    button(1, false);
    X.XSync(screen, 0);
    await settle(before);
    return "dragged";
  }
  if (step.open !== undefined) {
    const old = new Set(windows().map(({ id }) => id));
    const started = openIt(step.open);
    const isPage = /^https?:/.test(step.open);
    // Until a new window is there. A page may come into one that is already open.
    for (const until = Date.now() + 15_000; Date.now() < until; await Bun.sleep(50)) {
      if (windows().some(({ id }) => !old.has(id))) break;
      if (started.exitCode === null) continue;
      if (started.exitCode && !isPage) throw new Problem(`"${step.open}" didn't start. Is it installed?`);
      if (isPage) break;
    }
    await settle(performance.now(), 200, 500, 4_000);
    return `opened ${step.open}`;
  }
  if (step.window !== undefined) {
    const found = windows().find(({ title }) => title.toLowerCase().includes(step.window!.toLowerCase()));
    if (!found) throw new Problem(`There is no window "${step.window}"`);
    toFront(found.id);
    await settle(before);
    return `"${found.title}" is in front`;
  }
  if (step.wait !== undefined) {
    const wanted = step.wait.toLowerCase();
    const isShown = () => look().lines.some((line) => line.toLowerCase().includes(wanted));
    for (const until = Date.now() + 20_000; Date.now() < until; await Bun.sleep(200)) {
      if (isShown()) return `"${step.wait}" is there`;
      if (performance.now() - Math.max(before, changedAt) > STILL)
        throw new Problem(
          `"${step.wait}" isn't on the screen, and nothing moves. It may be further down: scroll. If something still works on it, wait again`,
        );
    }
    throw new Problem(`"${step.wait}" didn't come in 20 seconds`);
  }
  throw new Problem("A step needs click, type, key, scroll, drag, open, window or wait");
}

/** After so long without a change on the screen, words hardly come any more. */
const STILL = 8_000;
/** After whatever a person did last, the agent waits so long, or until they give it back. */
const HOLD = 60_000;
let heldUntil = 0;
const isHeld = () => Date.now() < heldUntil;
/** One after the other: two at the same mouse would click where the other one points. */
let turn: Promise<unknown> = Promise.resolve();
function inTurn<Result>(run: () => Promise<Result>) {
  const mine = turn.then(run);
  turn = mine.catch(() => {});
  return mine;
}

async function work({ steps, careful, whole }: { steps: Step[]; careful: boolean; whole: boolean }) {
  for (const until = Date.now() + 80_000; isHeld(); await Bun.sleep(300))
    if (Date.now() > until) return { text: "", held: true };
  const did: string[] = [];
  const start = version;
  let problem = "";
  for (const step of steps) {
    // Somebody took the mouse in the middle of it.
    if (isHeld()) {
      problem = "A person took over";
      break;
    }
    try {
      did.push(await act(step, careful));
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      problem = error.message;
      break;
    }
  }
  if (isHeld()) return { text: `Done: ${did.join("; ") || "nothing"}. A person took over.`, held: true };
  const words = await tell(whole || !steps.length, version !== start);
  const done = did.length ? `Done: ${did.join("; ")}.\n` : "";
  const stopped = problem ? `Stopped at step ${did.length + 1} of ${steps.length}: ${problem}.\n` : "";
  return { text: done + stopped + words, held: false };
}

Bun.serve({
  port: PORT,
  idleTimeout: 120,
  maxRequestBodySize: 1024 ** 2,
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return new Response("ok");
    if (url.pathname === "/picture") {
      const after = Number(url.searchParams.get("after") ?? 0);
      const isNew = () => version !== after;
      for (const until = Date.now() + 20_000; !isNew() && Date.now() < until;) await Bun.sleep(20);
      const { version: now, bytes } = picture();
      return new Response(bytes, {
        headers: { "Content-Type": "image/jpeg", "X-Version": `${now}`, "X-Held": isHeld() ? "yes" : "no" },
      });
    }
    if (request.method !== "POST") return new Response(null, { status: 404 });
    const body = (await request.json()) as { steps: Step[]; careful: boolean; whole: boolean; release?: boolean };
    if (url.pathname === "/work") return Response.json(await inTurn(() => work(body)));
    if (url.pathname === "/person") {
      heldUntil = body.release ? 0 : Date.now() + HOLD;
      // Whatever they changed, the agent sees all of it again.
      told = undefined;
      try {
        for (const step of body.steps) await inTurn(() => act(step, false));
      } catch (error) {
        if (!(error instanceof Problem)) throw error;
      }
      return Response.json({});
    }
    return new Response(null, { status: 404 });
  },
});
