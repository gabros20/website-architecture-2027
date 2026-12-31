import { afterEach, beforeEach, expect, test } from "bun:test";
import { whileVisible } from "./while-visible.ts";

const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
const look = (state: "visible" | "hidden") => {
  page.visibilityState = state;
  page.dispatchEvent(new Event("visibilitychange"));
};
let stop = () => {};
beforeEach(() => {
  page.visibilityState = "visible";
  Object.assign(globalThis, { document: page });
});
afterEach(() => {
  stop();
  Reflect.deleteProperty(globalThis, "document");
});

/** Resolves when `ask` was called that many times. */
function asked(times: number, fail = false) {
  let count = 0;
  const reached = new Promise<void>((resolve) => {
    stop = whileVisible(() => {
      if (++count === times) resolve();
      if (fail) throw new Error("offline");
    }, 0.01);
  });
  return { reached, count: () => count };
}

test("it asks again and again, also after a failure", async () => {
  await asked(3).reached;
  stop();
  await asked(3, true).reached;
});

test("a hidden page asks nothing, and asks at once when somebody comes back", async () => {
  const { reached, count } = asked(1);
  look("hidden");
  await Bun.sleep(60);
  expect(count()).toBe(0);
  look("visible");
  expect(count()).toBe(1);
  await reached;
});

test("nothing is asked after the page is gone", async () => {
  const { count } = asked(1);
  stop();
  look("visible");
  await Bun.sleep(60);
  expect(count()).toBe(0);
});
