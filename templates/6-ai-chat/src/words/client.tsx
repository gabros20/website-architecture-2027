import { useRouter } from "@tanstack/react-router";
import { problem, useWords } from "./index.ts";

/** The language of the page, how it writes dates and numbers, and the word for the line at its top. */
export function useLanguage() {
  const { locale, words } = useRouter().options.context;
  return { locale, intl: words.intl, loading: words.loading };
}

/** Turns a problem code into its sentence. */
export function useProblem() {
  const words = useWords();
  return (code: string) => problem(words, code);
}
