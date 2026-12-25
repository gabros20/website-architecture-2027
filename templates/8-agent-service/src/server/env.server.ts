import { z } from "../lib/zod.ts";

const whole = z.coerce.number().check(z.multipleOf(1), z.gte(1));

const Env = z.object({
  DATABASE_URL: z.string().check(z.minLength(1)),
  /** The first key. It may do everything. More of them: bun run key add <name>. */
  API_KEY: z.string().check(z.minLength(32)),
  PORT: z.prefault(whole, 4409),
  /** Everybody together, for models. When it is gone, tasks stop until tomorrow. */
  DOLLARS_A_DAY: z.prefault(z.coerce.number().check(z.gt(0)), 20),
  /** So many tasks one server works on at a time. They mostly wait for models. With 0 it only answers, and others work. */
  AT_ONCE: z.prefault(z.coerce.number().check(z.multipleOf(1), z.gte(0)), 20),
  /** Tasks in which nothing happened for so many days are deleted. Without it they stay. The books always stay. */
  KEEP_DAYS: z.optional(whole),
  AGENTS: z.prefault(z.string(), "agents"),
  /** A website whose visitors may ask one agent, see src/front.ts. Without it nobody gets in without a key. */
  SITE_URL: z.optional(z.url()),
  SITE_AGENT: z.prefault(z.string(), "guide"),
  /** All visitors together, in a day. */
  SITE_DOLLARS: z.prefault(z.coerce.number().check(z.gt(0)), 2),
  ANTHROPIC_KEY: z.optional(z.string()),
  OPENAI_KEY: z.optional(z.string()),
  OPENROUTER_KEY: z.optional(z.string()),
  MODEL_URL: z.optional(z.url()),
  MODEL_NAME: z.optional(z.string()),
  MODEL_KEY: z.optional(z.string()),
  /** How many tokens it takes at once. Ask its server: many are set to less than the model can do. */
  MODEL_WINDOW: z.optional(z.coerce.number().check(z.gte(4_000))),
  /** A model at MODEL_URL that sees pictures. */
  PICTURE_NAME: z.optional(z.string()),
  /** "on": answers come from a script. For trying things out without a key, in production too. */
  SCRIPT: z.optional(z.literal("on")),
  /** Lets agents search the web: a key of Brave, or the address of your own SearXNG. */
  SEARCH_KEY: z.optional(z.string()),
  SEARCH_URL: z.optional(z.url()),
  /** Where agents run code: "vercel", or the address of your own runner with its key. See deploy/SANDBOX.md. */
  SANDBOX: z.optional(z.union([z.literal("vercel"), z.url()])),
  SANDBOX_KEY: z.optional(z.string().check(z.minLength(32))),
  /** A service for traces, such as Langfuse or your own collector. It gets numbers and ids, never what anybody said. */
  OTEL_EXPORTER_OTLP_ENDPOINT: z.optional(z.url()),
  OTEL_EXPORTER_OTLP_HEADERS: z.optional(z.string()),
  OTEL_SERVICE_NAME: z.optional(z.string()),
  /** Hosts in your own network that tools may open. */
  INSIDE_HOSTS: z.optional(z.string()),
  DATABASE_CONNECTIONS: z.optional(whole),
});

/** Development needs no settings. Production has to give the first two. */
export const development = {
  DATABASE_URL: "pglite:.data/db",
  API_KEY: "development-only-key-not-for-production",
};

let cached: z.infer<typeof Env> | undefined;

/** The settings, checked once. A missing one stops the server with its name instead of failing later. */
export function env() {
  if (cached) return cached;
  const given = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value));
  const production = process.env.NODE_ENV === "production";
  const result = Env.safeParse(production ? given : { ...development, ...given });
  if (!result.success)
    throw new Error(`Missing or wrong settings: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  const { API_KEY, MODEL_URL, MODEL_NAME, SANDBOX, SANDBOX_KEY, ...more } = result.data;
  const { ANTHROPIC_KEY, OPENAI_KEY, OPENROUTER_KEY, SCRIPT } = more;
  if (production && API_KEY === development.API_KEY) throw new Error("API_KEY is the one for development");
  // Otherwise a misspelled name would let the script answer real people.
  if (production && !ANTHROPIC_KEY && !OPENAI_KEY && !OPENROUTER_KEY && !MODEL_URL && SCRIPT !== "on")
    throw new Error(
      "No model: give ANTHROPIC_KEY, OPENAI_KEY, OPENROUTER_KEY or MODEL_URL. SCRIPT=on tries it without",
    );
  if (!MODEL_URL !== !MODEL_NAME) throw new Error("MODEL_URL and MODEL_NAME go together");
  if (SANDBOX && SANDBOX !== "vercel" && !SANDBOX_KEY) throw new Error("SANDBOX needs its SANDBOX_KEY");
  cached = result.data;
  // The site is ours, so it may stand in our own network, or run on this machine while you build it.
  if (cached.SITE_URL)
    cached.INSIDE_HOSTS = [cached.INSIDE_HOSTS, new URL(cached.SITE_URL).host].filter(Boolean).join();
  return cached;
}
