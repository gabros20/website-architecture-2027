"use client";

import { createContext, use, type ReactNode } from "react";
import type { Problem, Words } from "./index.ts";
import type { Locale } from "./locales.ts";

/** What every component in the browser may need: the language, and the sentences for waiting and for things that go wrong. */
interface Language {
  locale: Locale;
  /** For dates and numbers: "en-GB". */
  intl: string;
  loading: string;
  problems: Words["problems"];
  broken: Words["broken"];
}

const Context = createContext<Language | null>(null);

export const LanguageProvider = ({ children, ...language }: Language & { children: ReactNode }) => (
  <Context value={language}>{children}</Context>
);

export function useLanguage() {
  const language = use(Context);
  if (!language) throw new Error("This component is outside LanguageProvider");
  return language;
}

/** Turns a problem code into its sentence. Anything unknown, such as a browser's own message, gets the general one. */
export function useProblem() {
  const { problems } = useLanguage();
  return (code: string) => (Object.hasOwn(problems, code) ? problems[code as Problem] : problems.failed);
}
