// The names of the made-up web lead to this machine, in this process only. `bun --preload ./names.ts …`
import dns from "node:dns";

const real = dns.lookup;
dns.lookup = ((name: string, options: unknown, done: (error: null, found: unknown) => void) =>
  name.endsWith(".example") ? done(null, [{ address: "127.0.0.1", family: 4 }]) : (real as unknown as (...all: unknown[]) => void)(name, options, done)) as unknown as typeof dns.lookup;
