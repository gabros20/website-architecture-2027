import { z } from "../lib/zod.ts";
import { SiteUrl } from "./site-url.ts";

const Env = z.object({
  DATABASE_URL: z.string().check(z.minLength(1)),
  SITE_URL: SiteUrl,
  BETTER_AUTH_SECRET: z.string().check(z.minLength(32)),
  SIGN_UP: z.optional(z.string()),
  MAIL_KEY: z.optional(z.string()),
  MAIL_FROM: z.optional(z.string()),
  MAIL_URL: z.optional(z.url()),
  GOOGLE_ID: z.optional(z.string()),
  GOOGLE_SECRET: z.optional(z.string()),
  ANTHROPIC_KEY: z.optional(z.string()),
  OPENAI_KEY: z.optional(z.string()),
  OPENROUTER_KEY: z.optional(z.string()),
  MODEL_URL: z.optional(z.url()),
  MODEL_NAME: z.optional(z.string()),
  MODEL_KEY: z.optional(z.string()),
  /** Lets a script answer in production too, for a demo. */
  SCRIPT: z.optional(z.literal("on")),
  /** How many tokens it takes at once. Ask its server: many are set to less than the model can do. */
  MODEL_WINDOW: z.optional(z.coerce.number().check(z.gte(4_000))),
  VOYAGE_KEY: z.optional(z.string()),
  MEANING_NAME: z.optional(z.string()),
  ELEVENLABS_KEY: z.optional(z.string()),
  VOICE_URL: z.optional(z.url()),
  VOICE_NAME: z.optional(z.string()),
  VOICE_KEY: z.optional(z.string()),
  /** A model at MODEL_URL that sees pictures. */
  PICTURE_NAME: z.optional(z.string()),
  /** Names that OpenTelemetry gave them. */
  OTEL_EXPORTER_OTLP_ENDPOINT: z.optional(z.url()),
  OTEL_EXPORTER_OTLP_HEADERS: z.optional(z.string()),
  OTEL_SERVICE_NAME: z.optional(z.string()),
  ELEVENLABS_VOICE: z.optional(z.string()),
  SPEECH_URL: z.optional(z.url()),
  SPEECH_NAME: z.optional(z.string()),
  SPEECH_VOICE: z.optional(z.string()),
  SPEECH_KEY: z.optional(z.string()),
  INSIDE_HOSTS: z.optional(z.string()),
  DATABASE_CONNECTIONS: z.optional(z.coerce.number().check(z.multipleOf(1), z.gte(1))),
  TRUSTED_PROXIES: z.optional(z.string()),
});

const development = {
  DATABASE_URL: "pglite:.data/db",
  SITE_URL: "http://localhost:4407",
  BETTER_AUTH_SECRET: "development-only-secret-not-for-production",
};

let cached: z.infer<typeof Env> | undefined;

/** The settings, checked once. In production a missing one stops the app with its name instead of failing later. */
export function env() {
  if (cached) return cached;
  const given = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value));
  const result = Env.safeParse(process.env.NODE_ENV === "production" ? given : { ...development, ...given });
  if (!result.success)
    throw new Error(`Missing or wrong settings: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  // A key without a sender would only fail with the first mail.
  if (result.data.MAIL_KEY && !result.data.MAIL_FROM) throw new Error("MAIL_KEY needs MAIL_FROM");
  if (!result.data.GOOGLE_ID !== !result.data.GOOGLE_SECRET) throw new Error("GOOGLE_ID and GOOGLE_SECRET go together");
  // Otherwise a misspelled name would let the script answer real people.
  const { ANTHROPIC_KEY, OPENAI_KEY, OPENROUTER_KEY, MODEL_URL, SCRIPT } = result.data;
  if (process.env.NODE_ENV === "production" && !(ANTHROPIC_KEY || OPENAI_KEY || OPENROUTER_KEY || MODEL_URL || SCRIPT))
    throw new Error(
      "No model: give ANTHROPIC_KEY, OPENAI_KEY, OPENROUTER_KEY or MODEL_URL. SCRIPT=on tries it without",
    );
  if (!result.data.MODEL_URL !== !result.data.MODEL_NAME) throw new Error("MODEL_URL and MODEL_NAME go together");
  if (result.data.MEANING_NAME && !result.data.MODEL_URL) throw new Error("MEANING_NAME needs MODEL_URL");
  if (result.data.PICTURE_NAME && !result.data.MODEL_URL) throw new Error("PICTURE_NAME needs MODEL_URL");
  if (!result.data.SPEECH_URL !== !result.data.SPEECH_NAME) throw new Error("SPEECH_URL and SPEECH_NAME go together");
  if (!result.data.VOICE_URL !== !result.data.VOICE_NAME) throw new Error("VOICE_URL and VOICE_NAME go together");
  cached = result.data;
  return cached;
}
