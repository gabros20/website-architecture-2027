import { createHash } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { DOLLAR } from "./cost.ts";
import { usage, type Task } from "./tables.server.ts";

/** One answer, for a service that collects traces. Only numbers and ids: what people say stays in our database. */
export interface Traced {
  run: {
    id: string;
    threadId: string;
    userId: string;
    status: string;
    why?: string | null;
    createdAt: Date;
    endedAt: Date;
  };
  /** Whether there is a tool of this name. A model can make one up, and could put anything into it. */
  isTool: (name: string) => boolean;
  /** Which agent it was, where there are several. */
  agent?: string | undefined;
  tools: { id: string; name: string; startedAt: Date; endedAt: Date; failed: boolean }[];
  /** For a helper: the run that sent it, and the call. */
  above?: { run: string; call: string } | undefined;
  /** The run at the very top, when that is another one than `above`. All of them are one trace. */
  top?: string | undefined;
}

type Facts = Record<string, string | number | boolean | undefined>;

// OpenTelemetry wants 16 letters. The same thing always gets the same ones, so sending it twice does no harm.
const idOf = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);
const nanos = (date: Date) => `${date.getTime()}000000`;
const valueOf = (value: string | number | boolean) =>
  typeof value === "string"
    ? { stringValue: value }
    : typeof value === "boolean"
      ? { boolValue: value }
      : Number.isInteger(value)
        ? { intValue: String(value) }
        : { doubleValue: value };
const attributes = (facts: Facts) =>
  Object.entries(facts).flatMap(([key, value]) => (value === undefined ? [] : [{ key, value: valueOf(value) }]));

const kindOf = (call: { task: Task | null }) => (call.task === "search" ? "retrieval" : "chat");

/** Whose model it is, from its id in `models.server.ts`. */
const providerOf = (model: string) =>
  /^(\w+):/.exec(model)?.[1] ??
  (model.startsWith("claude") ? "anthropic" : model.startsWith("gpt") ? "openai" : undefined);

/**
 * Sends one answer to the service in OTEL_EXPORTER_OTLP_ENDPOINT, such as Langfuse: a span for the answer, and one below
 * it for each call of a model and of a tool. The names are those of OpenTelemetry for AI. True when it arrived.
 */
export async function sendTrace(db: Db, { run, tools, isTool, agent, above, top }: Traced) {
  const { OTEL_EXPORTER_OTLP_ENDPOINT: to, OTEL_EXPORTER_OTLP_HEADERS: headers, OTEL_SERVICE_NAME: name } = env();
  if (!to) return false;
  const calls = await db.select().from(usage).where(eq(usage.about, run.id)).orderBy(asc(usage.createdAt));
  // An id of ours has 32 letters without its lines, which is just what a trace needs.
  const traceId = (top ?? above?.run ?? run.id).replaceAll("-", "");
  const root = idOf(run.id);
  const span = (id: string, title: string, start: Date, end: Date, failed: boolean, facts: Facts) => ({
    traceId,
    spanId: id,
    name: title,
    startTimeUnixNano: nanos(start),
    endTimeUnixNano: nanos(end > start ? end : start),
    attributes: attributes({
      "gen_ai.conversation.id": run.threadId,
      "user.id": run.userId,
      "gen_ai.agent.name": agent,
      ...facts,
    }),
    ...(failed && { status: { code: 2 } }),
  });
  const spans = [
    {
      ...span(root, "invoke_agent", run.createdAt, run.endedAt, /modelDown|refused|interrupted/.test(run.status), {
        "gen_ai.operation.name": "invoke_agent",
        "app.status": run.status,
        "error.type": run.why ?? undefined,
      }),
      kind: 1,
      ...(above && { parentSpanId: idOf(above.call) }),
    },
    ...calls.map((call) => ({
      ...span(
        idOf(call.id),
        `${kindOf(call)} ${call.model}`,
        call.startedAt ?? call.createdAt,
        call.createdAt,
        call.failed,
        {
          "gen_ai.operation.name": kindOf(call),
          "gen_ai.provider.name": providerOf(call.model),
          "gen_ai.request.model": call.model.replace(/^\w+:/, ""),
          "gen_ai.usage.input_tokens": call.fresh + call.cached + call.written,
          "gen_ai.usage.cache_read.input_tokens": call.cached,
          "gen_ai.usage.cache_write.input_tokens": call.written,
          // Its name until the end of 2026. Many services still read this one.
          "gen_ai.usage.cache_creation.input_tokens": call.written,
          "gen_ai.usage.output_tokens": call.output,
          "gen_ai.usage.reasoning.output_tokens": call.reasoning ?? undefined,
          // Not in the standard. Langfuse and others read it.
          "gen_ai.usage.cost": call.cost / DOLLAR,
          "app.first_word_ms": call.first ?? undefined,
          "app.task": call.task ?? undefined,
        },
      ),
      kind: 3,
      parentSpanId: root,
    })),
    ...tools.map((tool) => {
      const known = isTool(tool.name) ? tool.name : "other";
      return {
        ...span(idOf(`${run.id}:${tool.id}`), `execute_tool ${known}`, tool.startedAt, tool.endedAt, tool.failed, {
          "gen_ai.operation.name": "execute_tool",
          "gen_ai.tool.name": known,
        }),
        kind: 1,
        parentSpanId: root,
      };
    }),
  ];
  const resource = { attributes: attributes({ "service.name": name ?? "web" }) };
  const body = { resourceSpans: [{ resource, scopeSpans: [{ scope: { name: "app" }, spans }] }] };
  try {
    const response = await fetch(`${to.replace(/\/+$/, "")}/v1/traces`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headersIn(headers) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) console.error(`The trace service answered ${response.status}`);
    return response.ok;
  } catch (error) {
    console.error(error);
    return false;
  }
}

/** "Authorization=Bearer x,other=y", the way OpenTelemetry writes headers into one setting. */
const headersIn = (text = "") =>
  Object.fromEntries(
    text.split(",").flatMap((pair) => {
      const at = pair.indexOf("=");
      return at > 0 ? [[pair.slice(0, at).trim(), decodeURIComponent(pair.slice(at + 1).trim())] as const] : [];
    }),
  );
