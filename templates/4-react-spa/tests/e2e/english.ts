/** The English sentences of a words file that another language says differently. */
export function sentences(english: unknown, other: unknown): string[] {
  if (typeof english === "string") return english !== other && english.includes(" ") ? [english] : [];
  if (typeof english !== "object" || !english) return [];
  return Object.entries(english).flatMap(([key, value]) => sentences(value, (other as Record<string, unknown>)[key]));
}
