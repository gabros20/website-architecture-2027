import { KINDS } from "../features/voice/limits.ts";
import { z } from "../lib/zod.ts";
import { locales, type Locale } from "../words/locales.ts";
import { env } from "./env.server.ts";

/** Writes down what somebody said. */
export interface Listener {
  id: string;
  /** Dollars for an hour of sound. */
  price: number;
  /** `language` is a hint: the language of the page. People may speak another one. */
  hear: (sound: Blob, language: Locale) => Promise<{ text: string; seconds?: number | undefined }>;
}

/** The first one that is set up. Without any there is no button for it. */
export function listener(): Listener | undefined {
  const { ELEVENLABS_KEY, OPENAI_KEY, VOICE_URL, VOICE_NAME, VOICE_KEY } = env();
  if (VOICE_URL && VOICE_NAME) return own(VOICE_URL, VOICE_NAME, VOICE_KEY);
  if (ELEVENLABS_KEY) return elevenLabs(ELEVENLABS_KEY);
  if (OPENAI_KEY) return openAi(OPENAI_KEY);
  return undefined;
}

/** The languages a person here may speak, the one of the page first. */
const spoken = (language: Locale) => [language, ...locales.filter((l) => l !== language)];

export const elevenLabs = (key: string, url = "https://api.elevenlabs.io/v1"): Listener => ({
  id: "scribe_v3",
  price: 0.2,
  async hear(sound, language) {
    const [first, ...others] = spoken(language);
    const fields = [
      ["model_id", "scribe_v3"],
      ["language_code", first!],
      ...others.map((l) => ["secondary_language_codes", l]),
      // Otherwise it writes "(laughs)" into the question.
      ["tag_audio_events", "false"],
    ];
    const answer = await post(`${url}/speech-to-text`, { "xi-api-key": key }, sound, fields);
    return { text: answer.text, seconds: answer.audio_duration_secs };
  },
});

export const openAi = (key: string, url = "https://api.openai.com/v1"): Listener => ({
  id: "gpt-transcribe",
  price: 0.27,
  async hear(sound, language) {
    const fields = [["model", "gpt-transcribe"], ...spoken(language).map((l) => ["languages[]", l])];
    const answer = await post(`${url}/audio/transcriptions`, { Authorization: `Bearer ${key}` }, sound, fields);
    return { text: answer.text, seconds: answer.usage?.seconds };
  },
});

/** A server of your own that speaks the format of OpenAI, such as Speaches or whisper.cpp. It finds the language itself. */
export const own = (url: string, model: string, key?: string): Listener => ({
  id: `own:${model}`,
  price: 0,
  async hear(sound) {
    const headers: Record<string, string> = key ? { Authorization: `Bearer ${key}` } : {};
    return {
      text: (await post(`${url}/audio/transcriptions`, headers, sound, [["model", model]])).text,
    };
  },
});

const Answer = z.object({
  text: z.string(),
  audio_duration_secs: z.optional(z.number()),
  usage: z.optional(z.object({ seconds: z.optional(z.number()) })),
});

async function post(url: string, headers: Record<string, string>, sound: Blob, fields: string[][]) {
  const form = new FormData();
  for (const [name, value] of fields) form.append(name!, value!);
  form.append("file", sound, `voice.${KINDS[sound.type as keyof typeof KINDS]}`);
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}: ${await response.text()}`);
  return Answer.parse(await response.json());
}
