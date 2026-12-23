/**
 * What the log may say about an error. Drizzle writes the values of a query into its message, and those are names,
 * addresses and login tokens that still work. The query, the reason and the place stay.
 */
export function forLog(value: unknown): unknown {
  if (typeof value === "string") return value.replace(/\nparams: [^]*?(?=\n\s+at |$)/, "");
  if (!(value instanceof Error)) return value;
  const { code, digest } = value as { code?: string; digest?: string };
  const marks = [code, digest].filter(Boolean).join(", ");
  return [`${String(forLog(value.stack ?? String(value)))}${marks && ` (${marks})`}`]
    .concat(value.cause ? String(forLog(value.cause)) : [])
    .join("\ncaused by ");
}

/**
 * From here on, whatever this server writes as an error goes through forLog, also what the framework and the login
 * write by themselves. An error service (Sentry, Axiom) does not read the log: give it forLog(error) too.
 */
export function cleanLogs() {
  const write = console.error;
  console.error = (...what: unknown[]) => write(...what.map(forLog));
}
