import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { embedMany, type EmbeddingModel } from "ai";
import { env } from "./env.server.ts";

/** Turns texts into numbers that are close together when the texts mean the same. */
export interface Embedder {
  id: string;
  /** Dollars for a million tokens. */
  price: number;
  /** A question is read differently from a text that may answer it. */
  embed: (texts: string[], as: "question" | "text") => Promise<{ meanings: number[][]; tokens: number }>;
}

const size = 1024;

/** The first one that has a key. Without any, files are found by their words alone, which already works well. */
export function embedder(): Embedder | undefined {
  const { VOYAGE_KEY, OPENAI_KEY, MODEL_URL, MODEL_KEY, MEANING_NAME } = env();
  if (VOYAGE_KEY) return voyage(VOYAGE_KEY);
  if (MODEL_URL && MEANING_NAME) {
    const own = createOpenAICompatible({ name: "own", baseURL: MODEL_URL, apiKey: MODEL_KEY });
    return through(`own:${MEANING_NAME}`, own.embeddingModel(MEANING_NAME), 0);
  }
  if (OPENAI_KEY)
    return through(
      "text-embedding-3-small",
      createOpenAI({ apiKey: OPENAI_KEY }).embedding("text-embedding-3-small"),
      0.02,
    );
  return undefined;
}

const through = (id: string, model: Exclude<EmbeddingModel, string>, price: number): Embedder => ({
  id,
  price,
  async embed(values) {
    const { embeddings, usage } = await embedMany({ model, values, providerOptions: { openai: { dimensions: size } } });
    if (embeddings.some((e) => e.length !== size)) throw new Error(`${id} does not give ${size} numbers`);
    return { meanings: embeddings, tokens: usage.tokens };
  },
});

/** Voyage reads Hungarian and other small languages best among those we compared. Its format is its own. */
const voyage = (key: string): Embedder => ({
  id: "voyage-4-lite",
  price: 0.02,
  async embed(texts, as) {
    const response = await fetch("https://api.voyageai.com/v1/embeddings", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "voyage-4-lite",
        input: texts,
        input_type: as === "question" ? "query" : "document",
        output_dimension: size,
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`Voyage answered ${response.status}`);
    const { data, usage } = (await response.json()) as {
      data: { embedding: number[]; index: number }[];
      usage: { total_tokens: number };
    };
    return { meanings: data.toSorted((a, b) => a.index - b.index).map((d) => d.embedding), tokens: usage.total_tokens };
  },
});
