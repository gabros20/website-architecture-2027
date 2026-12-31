// The page of `bun run watch` in a real browser, with a service that answers when the test says so. Not after a second:
// on a busy computer the line had come and gone before anybody looked.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { watch } from "../watch/serve.ts";

const TASK = {
  id: "0198f0a0-0000-7000-8000-000000000001",
  agent: "researcher",
  title: "Compare two papers",
  state: "working",
  createdAt: new Date().toISOString(),
  dollars: { spent: 0.01, most: 0.5 },
  questions: [],
};
let answer = Promise.withResolvers<void>();
let started = 0;
let useComputer = false;
/** How many questions for the agents still fail. */
let lost = 0;
let isHeld = false;
const hungUp: string[] = [];
/** What arrived at the computer. */
const done: object[] = [];
const service = Bun.serve({
  port: 0,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    await answer.promise;
    if (pathname.endsWith("/agents") && lost > 0) return (lost--, new Response("", { status: 401 }));
    if (pathname.endsWith("/agents"))
      return Response.json({ agents: [{ name: "researcher", about: "Looks it up", calls: true }] });
    if (pathname.endsWith("/call")) {
      if (request.method === "DELETE") return (hungUp.push(pathname), Response.json({}));
      const { sdp } = (await request.json()) as { sdp: string };
      return Response.json(
        { sdp: await js<string>(`window.voice(${JSON.stringify(sdp)})`), minutes: 30 },
        { status: 201 },
      );
    }
    if (pathname.endsWith("/screen")) {
      if (request.method === "GET") {
        const isNew = new URL(request.url).searchParams.get("after") === "0";
        if (!isNew) await Bun.sleep(100);
        const headers = { "Content-Type": "image/gif", "X-Version": "1", "X-Held": isHeld ? "yes" : "no" };
        return new Response(Buffer.from("R0lGODlhAQABAAAAACw=", "base64"), { headers });
      }
      const hands = (await request.json()) as { steps: object[]; release: boolean };
      isHeld = !hands.release;
      done.push(...hands.steps);
      return Response.json({});
    }
    if (pathname.endsWith("/events") && useComputer) {
      const parts = [{ type: "tool", id: "1", name: "computer", about: "" }];
      return new Response(`data: ${JSON.stringify({ n: 1, turn: "a", parts })}\n\n`, {
        headers: { "Content-Type": "text/event-stream" },
      });
    }
    if (pathname.endsWith("/events")) return new Response("", { headers: { "Content-Type": "text/event-stream" } });
    if (request.method === "POST") return (started++, Response.json(TASK, { status: 201 }));
    return Response.json(pathname.endsWith("/tasks") ? { tasks: [TASK] } : TASK);
  },
});
let page: Awaited<ReturnType<typeof watch>>;
let view: Bun.WebView;
beforeAll(async () => {
  page = await watch({ service: service.url.origin, key: "the-key", port: 0 });
  view = new Bun.WebView({ width: 390, height: 844 });
});
afterAll(() => {
  view.close();
  return Promise.all([service.stop(true), page.stop(true)]);
});

/** The page answers one question at a time, and the service of this test has questions too. */
let before: Promise<unknown> = Promise.resolve();
function js<T>(code: string) {
  const said = before.then(() => view.evaluate<T>(code));
  before = said.catch(() => {});
  return said;
}
async function until(code: string) {
  for (let i = 0; i < 100; i++, await Bun.sleep(50)) if (await js<boolean>(code).catch(() => false)) return;
  throw new Error(`Never: ${code}\n${await js<string>("document.body.innerText")}`);
}
/** The page from its beginning. After a look at the same address, or a reload, the old one would still answer for a while. */
async function open(hash = "") {
  await view.navigate("about:blank");
  await view.navigate(`http://localhost:${page.port}/${hash}`);
}
/** Whether the line can be seen once it has faded in. The end is asked for, not waited for: on a busy computer this
 * browser, which nobody looks at, draws no pictures and its fades stand still. */
const LINE = `(() => {
  const line = document.querySelector(".progress");
  for (const fade of line.getAnimations()) fade.finish();
  return getComputedStyle(line).opacity === "1" && line.checkVisibility();
})()`;
const NO_LINE = "document.querySelector('.progress').hidden";

test("until the first answer, the page shows that it is on its way, and claims nothing", async () => {
  await view.navigate(`http://localhost:${page.port}/`);
  await until(LINE);
  expect(await js<string>("document.body.innerText")).not.toMatch(/No task yet|Nobody at work/);
  answer.resolve();
  await until("document.body.innerText.includes('Compare two papers')");
  await until(NO_LINE);
  expect(await js<string>("document.querySelector('#sum').textContent")).toBe("1 at work");
});

test("an impatient second click doesn't start the task twice", async () => {
  await view.navigate(`http://localhost:${page.port}/`);
  await until("document.querySelector('#agent').value === 'researcher'");
  answer = Promise.withResolvers();
  await js(`(() => {
    document.querySelector("#new").open = true;
    document.querySelector("#text").value = "Compare two papers";
    for (let i = 0; i < 2; i++) document.querySelector("#start button").click();
  })()`);
  await until(LINE);
  answer.resolve();
  await until("location.hash.length > 1");
  expect(started).toBe(1);
});

test("a list of agents that failed once is asked for again, or nobody could start or call one", async () => {
  lost = 1;
  await open();
  await until("document.querySelector('#agent').value === 'researcher'");
  expect(lost).toBe(0);
});

test("a person takes the computer, clicks, types, and gives it back", async () => {
  useComputer = true;
  await open(`#${TASK.id}`);
  await until("!document.querySelector('#computer').hidden");
  await js("document.querySelector('#computer').open = true");
  await until("!document.querySelector('#screen').hidden");
  const click = async () => {
    const at = "document.querySelector('#picture').getBoundingClientRect()";
    const [x, y] = await js<[number, number]>(`[${at}.x + ${at}.width / 2, ${at}.y + ${at}.height / 2]`);
    await view.click(x, y);
  };
  // Whoever only watches changes nothing.
  await click();
  await js("document.querySelector('#take').click()");
  await until("document.querySelector('#take').textContent === 'Give it back'");
  await click();
  await view.type("Ł ž");
  await view.press("Enter");
  // How the letters are put together depends on how fast they went.
  const words = () =>
    done
      .slice(1)
      .map((step) => (step as { type: string }).type)
      .join("");
  for (let i = 0; i < 100 && words().length < 4; i++) await Bun.sleep(20);
  expect(done[0]).toEqual({ click: [640, 400] });
  expect(words()).toBe("Ł ž\n");
  expect(isHeld).toBe(true);
  await js("document.querySelector('#take').click()");
  await until("document.querySelector('#take').textContent === 'Take over'");
  expect(isHeld).toBe(false);
});

test("a person calls an agent, is heard, mutes and hangs up", async () => {
  await open(`#${TASK.id}`);
  await until("!document.querySelector('#call').hidden");
  // Never the real microphone: a sound that is made here and can't be heard. The voice is another end in the same page.
  await js(`(() => {
    const context = new AudioContext();
    const quiet = () => context.createMediaStreamDestination().stream;
    window.mine = quiet();
    navigator.mediaDevices.getUserMedia = () => Promise.resolve(window.mine);
    window.voice = async (sdp) => {
      const other = (window.other = new RTCPeerConnection());
      other.ondatachannel = ({ channel }) => (window.channel = channel);
      await other.setRemoteDescription({ type: "offer", sdp });
      for (const track of quiet().getTracks()) other.addTrack(track);
      await other.setLocalDescription();
      while (other.iceGatheringState !== "complete") await new Promise((done) => setTimeout(done, 20));
      return other.localDescription.sdp;
    };
  })()`);
  await js("document.querySelector('#call').click()");
  await until("document.querySelector('#with').textContent === 'On the line with researcher'");
  await until("window.other.connectionState === 'connected'");
  expect(await js<boolean>("document.querySelector('#call').hidden")).toBe(true);
  await js("document.querySelector('#mute').click()");
  expect(await js<boolean>("window.mine.getAudioTracks()[0].enabled")).toBe(false);
  await js("document.querySelector('#hang-up').click()");
  await until("document.querySelector('#line').hidden && !document.querySelector('#call').hidden");
  expect(await js<string>("window.mine.getAudioTracks()[0].readyState")).toBe("ended");
  for (let i = 0; i < 100 && !hungUp.length; i++) await Bun.sleep(20);
  expect(hungUp).toEqual([`/v1/tasks/${TASK.id}/call`]);
});
