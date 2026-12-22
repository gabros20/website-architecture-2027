/** The English sentences of a words file that the Hungarian one says differently. */
export function sentences(english: unknown, hungarian: unknown): string[] {
  if (typeof english === "string") return english !== hungarian && english.includes(" ") ? [english] : [];
  if (typeof english !== "object" || !english) return [];
  return Object.entries(english).flatMap(([key, value]) =>
    sentences(value, (hungarian as Record<string, unknown>)[key]),
  );
}
