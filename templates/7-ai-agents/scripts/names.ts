// `bun run preview` loads this into the server first: the name of the app in scripts/app.ts leads to this computer.
import dns from "node:dns";

export const APP_HOST = "ink.example.com";

const real = dns.lookup;
dns.lookup = ((name: string, options: object, done: (error: null, found: dns.LookupAddress[]) => void) =>
  name === APP_HOST
    ? done(null, [{ address: "127.0.0.1", family: 4 }])
    : (real as (...all: unknown[]) => void)(name, options, done)) as typeof dns.lookup;
