import type { ZodMiniType } from "zod/mini";

const base = import.meta.env.VITE_API_URL ?? "";

/** True in a build that carries the sample API with it: a demo or a preview without a backend. */
export const usesSampleData = import.meta.env.VITE_SAMPLE_DATA === "true";

/** Carries one request. This is the network, the sample API or a test. */
export type Send = (path: string, init: RequestInit) => Promise<Response>;

const network: Send = (path, init) => fetch(base + path, init);
const sample: Send = async (path, init) => (await import("../../mock/browser.ts")).send(path, init);

/** An answer the API gave on purpose: 401, 409 and so on. `message` is safe to show. */
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Options = { method?: string; body?: unknown };
export type Http = <T>(schema: ZodMiniType<T>, path: string, options?: Options) => Promise<T>;

/** Every answer is checked against a schema before the app sees it. */
export const createHttp = (send: Send): Http =>
  async function http(schema, path, options = {}) {
    const answer = await send(`/api${path}`, {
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
  };

/** The one place that talks to the API. */
export const http = createHttp(usesSampleData ? sample : network);
