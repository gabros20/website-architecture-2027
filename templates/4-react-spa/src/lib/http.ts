import type { ZodMiniType } from "zod/mini";
import { fallback, z } from "./zod.ts";
import { getLang } from "../words/index.ts";

const base = import.meta.env.VITE_API_URL ?? "";

/** True in a build that carries the sample API with it: a demo or a preview without a backend. */
export const usesSampleData = import.meta.env.VITE_SAMPLE_DATA === "true";

/** Carries one request. This is the network, the sample API or a test. */
export type Send = (path: string, init: RequestInit) => Promise<Response>;

const network: Send = (path, init) => fetch(base + path, init);
const sample: Send = async (path, init) => (await import("../../mock/browser.ts")).send(path, init);

/** An answer the API gave on purpose: 401, 409 and so on. Status 0 is no answer at all. `code` picks the words that the
 * visitor sees. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  /** For a form: a code for each field that the API refused. */
  readonly fields: Record<string, string>;
  constructor(status: number, message: string, code = "", fields = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

interface Options {
  method?: string;
  /** Sent as JSON. FormData goes as it is, with its files. */
  body?: unknown;
  /** Query gives one to every `queryFn`. With it, a search that is out of date stops. */
  signal?: AbortSignal;
  /** How long to wait for the whole answer. */
  seconds?: number;
}

/** What an API says when it refuses. Whatever is missing or odd is left out. */
const Refusal = z.object({
  error: fallback(z.string(), ""),
  code: fallback(z.string(), ""),
  fields: fallback(z.record(z.string(), z.unknown()), {}),
});
export type Http = <T>(schema: ZodMiniType<T>, path: string, options?: Options) => Promise<T>;

/** Every answer is checked against a schema before the app sees it. */
export const createHttp = (send: Send): Http =>
  async function http(schema, path, { method = "GET", body, signal, seconds } = {}) {
    const file = body instanceof FormData;
    const late = AbortSignal.timeout((seconds ?? (file ? 300 : 15)) * 1000);
    let answer: Response, text: string;
    try {
      answer = await send(`/api${path}`, {
        method,
        credentials: base ? "include" : "same-origin",
        signal: signal ? AbortSignal.any([signal, late]) : late,
        // The language of the app, not of the browser: an API may answer with names in it.
        headers: {
          "accept-language": getLang(),
          ...(body === undefined || file ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: file ? body : JSON.stringify(body) }),
      });
      text = await answer.text();
    } catch (error) {
      signal?.throwIfAborted(); // the page moved on, nothing is wrong
      throw new HttpError(0, String(error), "offline");
    }
    const data = json(text);
    if (answer.ok) return schema.parse(data);
    const { error, code, fields } = Refusal.safeParse(data).data ?? { error: "", code: "", fields: {} };
    const named = Object.entries(fields).filter(([, why]) => typeof why === "string");
    throw new HttpError(answer.status, error || `HTTP ${answer.status}`, code, Object.fromEntries(named));
  };

/** Null for an empty answer, and for one that is not JSON, like the page of a proxy. */
function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The one place that talks to the API. */
export const http = createHttp(usesSampleData ? sample : network);
