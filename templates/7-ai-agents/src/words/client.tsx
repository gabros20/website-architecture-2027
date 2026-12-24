import { useRouter } from "@tanstack/react-router";
import { problem, useWords } from "./index.ts";

/** The language of the page, and the word for the line at its top. */
export function useLanguage() {
  const { locale, words } = useRouter().options.context;
  return { locale, loading: words.loading };
}

/** Turns a problem code into its sentence. */
export function useProblem() {
  const words = useWords();
  return (code: string) => problem(words, code);
}
