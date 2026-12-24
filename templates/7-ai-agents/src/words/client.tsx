import { useRouter } from "@tanstack/react-router";
import { problem, useWords } from "./index.ts";

/** The language of the page. */
export const useLanguage = () => ({ locale: useRouter().options.context.locale });

/** Turns a problem code into its sentence. */
export function useProblem() {
  const words = useWords();
  return (code: string) => problem(words, code);
}
