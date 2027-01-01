// Docker asks this every 30 seconds: node healthy.mjs http://127.0.0.1:3000/api/health
// Docker restarts a server that ended, and leaves one alone that hangs. So after three times without any answer this ends
// the server, and `restart: unless-stopped` starts it again. An answer like "the database is away" is not a reason: a
// restart wouldn't bring the database back.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const MISSES = "/tmp/no-answer";
const health = process.argv[2];
const ask = (url) => fetch(url, { signal: AbortSignal.timeout(8_000) }).catch(() => null);
// The second one is a small file, or "not here". Either way nobody asks the database for it.
const [well, any] = await Promise.all([ask(health), ask(new URL("/theme.js", health))]);

try {
  if (well || any) writeFileSync(MISSES, "");
  else {
    appendFileSync(MISSES, ".");
    if (readFileSync(MISSES, "utf8").length >= 3) {
      writeFileSync(MISSES, "");
      end();
    }
  }
} catch (error) {
  console.error(error);
}
process.exit(well?.ok ? 0 : 1);

/** Ends the server with everything it started. With `init: true` it is a child of process 1. Without it, it is process 1
 * itself, which nobody in here can end: then the host has to. */
function end() {
  if (/^(bun|node|MainThread)/.test(readFileSync("/proc/1/comm", "utf8")))
    return console.error("It hangs, and needs `init: true` to start again");
  const children = readFileSync("/proc/1/task/1/children", "utf8").trim().split(" ");
  for (const pid of children.filter(Boolean)) process.kill(Number(pid), "SIGKILL");
}
