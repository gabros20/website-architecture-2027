import type { ZodMiniType } from "zod/mini";

const base = import.meta.env.VITE_API_URL ?? "";

/** An answer the API gave on purpose: 401, 409 and so on. `message` is safe to show. */
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** The one place that talks to the API. Every answer is checked against a schema before the app sees it. */
export async function http<T>(schema: ZodMiniType<T>, path: string, options: { method?: string; body?: unknown } = {}) {
  const answer = await fetch(`${base}/api${path}`, {
    method: options.method ?? "GET",
    credentials: base ? "include" : "same-origin",
    signal: AbortSignal.timeout(15_000),
    ...(options.body === undefined
      ? {}
      : { body: JSON.stringify(options.body), headers: { "content-type": "application/json" } }),
  });
  const data: unknown = await answer.json().catch(() => null);
  if (!answer.ok) {
    const message = data && typeof data === "object" && "error" in data ? String(data.error) : "";
    throw new HttpError(answer.status, message || "The server could not do that. Try again in a moment.");
  }
  return schema.parse(data);
}
