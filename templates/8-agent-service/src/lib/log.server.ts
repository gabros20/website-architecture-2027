/** Without the values of a query. They end where the stack begins, and that is looked for from the end: somebody can
 * have typed lines that look like one. */
function withoutValues(text: string) {
  const at = text.indexOf("\nparams: ");
  if (at < 0) return text;
  const lines = text.slice(at + 1).split("\n");
  let stack = lines.length;
  while (/^[ \t]+at /.test(lines[stack - 1] ?? "")) stack--;
  return [text.slice(0, at), ...lines.slice(stack)].join("\n");
}

/**
 * What the log may say about an error. Drizzle writes the values of a query into its message, and those are names,
 * addresses and login tokens that still work. The query, the reason and the place stay.
 */
export function forLog(value: unknown): unknown {
  if (typeof value === "string") return withoutValues(value);
  if (!(value instanceof Error)) return value;
  const { code, digest } = value as { code?: string; digest?: string };
  const marks = [code, digest].filter(Boolean).join(", ");
  return [`${String(forLog(value.stack ?? String(value)))}${marks && ` (${marks})`}`]
    .concat(value.cause ? String(forLog(value.cause)) : [])
    .join("\ncaused by ");
}

/** One line for a request that went wrong: "POST /api/booking/* (number)". The proxy in `deploy/` and Vercel give every
 * request a number, and the same one stands in their line with the time it took. What is behind a question mark and long
 * random parts of an address stay out: links from mails work with those. */
export function requestForLog(
  method: string,
  path: string,
  header: (name: string) => string | string[] | null | undefined,
) {
  const number = String(header("x-request-id") ?? header("x-vercel-id") ?? "");
  const where = path.replace(/\?[^]*|[\w-]{20,}/g, "*").slice(0, 200);
  return `${method} ${where} (${/^[\w:.-]{1,100}$/.test(number) ? number : "no number"})`;
}

/**
 * From here on, whatever this server writes as an error goes through forLog, also what the framework and the login
 * write by themselves. An error service (Sentry, Axiom) does not read the log: give it forLog(error) too.
 */
export function cleanLogs() {
  const write = console.error;
  console.error = (...what: unknown[]) => write(...what.map(forLog));
}
