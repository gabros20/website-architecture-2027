import { env } from "./env.server.ts";

/** Reads a text aloud. */
export interface Speaker {
  id: string;
  /** Dollars for a million letters. */
  price: number;
  /** MP3, which every browser plays. */
  say: (text: string) => Promise<ArrayBuffer>;
}

/**
 * The first one that is set up. Without any the voices of the person's own device read, which cost nothing.
 * OpenAI isn't here: its speech service ends on 6 January 2027, and what follows it is a live conversation.
 */
export function speaker(): Speaker | undefined {
  const { ELEVENLABS_KEY, ELEVENLABS_VOICE, SPEECH_URL, SPEECH_NAME, SPEECH_VOICE, SPEECH_KEY } = env();
  if (SPEECH_URL && SPEECH_NAME) return ownSpeaker(SPEECH_URL, SPEECH_NAME, SPEECH_VOICE, SPEECH_KEY);
  if (ELEVENLABS_KEY) return elevenLabsSpeaker(ELEVENLABS_KEY, ELEVENLABS_VOICE);
  return undefined;
}

export const elevenLabsSpeaker = (
  key: string,
  voice = "JBFqnCBsd6RMkjVDRZzb",
  url = "https://api.elevenlabs.io/v1",
): Speaker => ({
  id: "eleven_v4_turbo",
  price: 40,
  say: (text) =>
    post(
      `${url}/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`,
      { "xi-api-key": key },
      { text, model_id: "eleven_v4_turbo" },
    ),
});

/** A server of your own that speaks the format of OpenAI, such as Speaches or Kokoro-FastAPI. */
export const ownSpeaker = (url: string, model: string, voice = "default", key?: string): Speaker => ({
  id: `own:${model}`,
  price: 0,
  say: (input) =>
    post(`${url}/audio/speech`, key ? { Authorization: `Bearer ${key}` } : {}, {
      model,
      voice,
      input,
      response_format: "mp3",
    }),
});

async function post(url: string, headers: Record<string, string>, body: object) {
  const response = await fetch(url, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}: ${await response.text()}`);
  return response.arrayBuffer();
}
