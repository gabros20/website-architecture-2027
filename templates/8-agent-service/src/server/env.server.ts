import { z } from "../lib/zod.ts";

const whole = z.coerce.number().check(z.multipleOf(1), z.gte(1));

/** A list with commas between its words, each of this form. */
const words = (form: RegExp) =>
  z.pipe(
    z.pipe(
      z.prefault(z.string(), ""),
      z.transform((list) =>
        list
          .split(",")
          .map((one) => one.trim())
          .filter(Boolean),
      ),
    ),
    z.array(z.string().check(z.regex(form))),
  );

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
  /** A bot of Telegram, from @BotFather. Without it there is none. */
  TELEGRAM_BOT_TOKEN: z.optional(z.string().check(z.regex(/^\d+:[\w-]{20,}$/))),
  /** Who may write to it: numbers with commas between them. It tells everybody else their number, and nothing more. */
  TELEGRAM_ALLOW: z.pipe(
    words(/^\d+$/),
    z.transform((all) => all.map(Number)),
  ),
  TELEGRAM_AGENT: z.prefault(z.string(), "lead"),
  /** Everybody there together, in a day. */
  TELEGRAM_DOLLARS: z.prefault(z.coerce.number().check(z.gt(0)), 5),
  /** Your own server for the Bot API, if you have one. */
  TELEGRAM_API: z.prefault(z.url(), "https://api.telegram.org"),
  /** An app of Slack. Without its token there is none, and without the signing secret nobody could tell who calls. */
  SLACK_BOT_TOKEN: z.optional(z.string().check(z.regex(/^xoxb-[\w-]+$/))),
  SLACK_SIGNING_SECRET: z.optional(z.string().check(z.minLength(16))),
  /** Who may write to it: ids of people with commas between them, such as U012AB3CD. It tells everybody else theirs. */
  SLACK_ALLOW: words(/^[UW]\w+$/),
  SLACK_AGENT: z.prefault(z.string(), "lead"),
  /** Everybody there together, in a day. */
  SLACK_DOLLARS: z.prefault(z.coerce.number().check(z.gt(0)), 5),
  /** Something that answers like Slack, for tests. */
  SLACK_API: z.prefault(z.url(), "https://slack.com/api/"),
  /** An app of GitHub, with its number, its private key and the private repositories in which it answers. */
  GITHUB_APP_ID: z.optional(z.string().check(z.regex(/^\d+$/))),
  GITHUB_APP_KEY: z.optional(z.string()),
  GITHUB_REPOS: words(/^[\w.-]+\/[\w.-]+$/),
  /** Who may write to it: numbers of people with commas between them. The log says the number of everybody else. */
  GITHUB_ALLOW: z.pipe(
    words(/^\d+$/),
    z.transform((all) => all.map(Number)),
  ),
  GITHUB_AGENT: z.prefault(z.string(), "lead"),
  /** Everybody there together, in a day. */
  GITHUB_DOLLARS: z.prefault(z.coerce.number().check(z.gt(0)), 5),
  /** Your own GitHub Enterprise: https://github.example/api/v3 */
  GITHUB_API: z.prefault(z.url(), "https://api.github.com"),
  /** The address of this service, so that Telegram can call it. Without it the service asks Telegram instead. */
  PUBLIC_URL: z.optional(z.url()),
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
  /** Writes down voice messages: ElevenLabs, OPENAI_KEY from above, or a server of your own that speaks its format. */
  ELEVENLABS_KEY: z.optional(z.string()),
  VOICE_URL: z.optional(z.url()),
  VOICE_NAME: z.optional(z.string()),
  VOICE_KEY: z.optional(z.string()),
  /** Answers them with sound: ElevenLabs with this voice, or a server of your own. */
  ELEVENLABS_VOICE: z.optional(z.string()),
  SPEECH_URL: z.optional(z.url()),
  SPEECH_NAME: z.optional(z.string()),
  SPEECH_VOICE: z.optional(z.string()),
  SPEECH_KEY: z.optional(z.string()),
  /** Lets people call an agent: a voice model of OpenAI, or one at an address of your own that speaks its protocol. */
  CALL_MODEL: z.optional(z.string()),
  CALL_VOICE: z.prefault(z.string(), "marin"),
  CALL_URL: z.optional(z.url()),
  CALL_KEY: z.optional(z.string()),
  /** Lets agents search the web: a key of Brave, or the address of your own SearXNG. */
  SEARCH_KEY: z.optional(z.string()),
  SEARCH_URL: z.optional(z.url()),
  /** Where agents run code: "vercel", "e2b", or the address of your own runner with its key. See deploy/SANDBOX.md. */
  SANDBOX: z.optional(z.union([z.enum(["vercel", "e2b"]), z.url()])),
  SANDBOX_KEY: z.optional(z.string().check(z.minLength(32))),
  /** What a computer of an agent may reach: "example.com,*.example.org", or "*" for everything that is public. Empty is nothing. */
  COMPUTER_HOSTS: z.prefault(
    z.string().check(z.regex(/^(\*|(\*\.)?[a-z0-9.-]+(,(\*\.)?[a-z0-9.-]+)*)?$/, "example.com,*.example.org or *")),
    "",
  ),
  /** A service for traces, such as Langfuse or your own collector. It gets numbers and ids, never what anybody said. */
  OTEL_EXPORTER_OTLP_ENDPOINT: z.optional(z.url()),
  OTEL_EXPORTER_OTLP_HEADERS: z.optional(z.string()),
  OTEL_SERVICE_NAME: z.optional(z.string()),
  /** Apps of yours whose alarms the agent "incident" looks into, each with its key for operators: address=key. */
  OPS_KEYS: z.pipe(
    words(/^https?:\/\/[^\s=/]+=\S{32,}$/),
    z.transform((all) =>
      all.map((one) => ({ origin: one.slice(0, one.indexOf("=")), key: one.slice(one.indexOf("=") + 1) })),
    ),
  ),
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
  const { ANTHROPIC_KEY, OPENAI_KEY, OPENROUTER_KEY, SCRIPT, SLACK_BOT_TOKEN, SLACK_SIGNING_SECRET } = more;
  const { GITHUB_APP_ID, GITHUB_APP_KEY, GITHUB_REPOS } = more;
  if (production && API_KEY === development.API_KEY) throw new Error("API_KEY is the one for development");
  // Otherwise a misspelled name would let the script answer real people.
  if (production && !ANTHROPIC_KEY && !OPENAI_KEY && !OPENROUTER_KEY && !MODEL_URL && SCRIPT !== "on")
    throw new Error(
      "No model: give ANTHROPIC_KEY, OPENAI_KEY, OPENROUTER_KEY or MODEL_URL. SCRIPT=on tries it without",
    );
  if (!MODEL_URL !== !MODEL_NAME) throw new Error("MODEL_URL and MODEL_NAME go together");
  if (more.CALL_MODEL && !more.CALL_URL && !OPENAI_KEY) throw new Error("CALL_MODEL needs OPENAI_KEY or CALL_URL");
  if (!more.VOICE_URL !== !more.VOICE_NAME) throw new Error("VOICE_URL and VOICE_NAME go together");
  if (!more.SPEECH_URL !== !more.SPEECH_NAME) throw new Error("SPEECH_URL and SPEECH_NAME go together");
  if (!SLACK_BOT_TOKEN !== !SLACK_SIGNING_SECRET)
    throw new Error("SLACK_BOT_TOKEN and SLACK_SIGNING_SECRET go together");
  if (!GITHUB_APP_ID !== !GITHUB_APP_KEY) throw new Error("GITHUB_APP_ID and GITHUB_APP_KEY go together");
  if (GITHUB_APP_ID && !GITHUB_REPOS.length) throw new Error("GITHUB_APP_ID needs GITHUB_REPOS");
  if (SANDBOX?.startsWith("http") && !SANDBOX_KEY) throw new Error("SANDBOX needs its SANDBOX_KEY");
  if (SANDBOX === "e2b" && !process.env.E2B_API_KEY) throw new Error("SANDBOX=e2b needs E2B_API_KEY");
  cached = result.data;
  // The site and the apps are ours, so they may stand in our own network, or run on this machine while you build them.
  const ours = [cached.SITE_URL, ...cached.OPS_KEYS.map(({ origin }) => origin)].filter((one) => one !== undefined);
  cached.INSIDE_HOSTS = [cached.INSIDE_HOSTS, ...ours.map((one) => new URL(one).host)].filter(Boolean).join();
  return cached;
}
