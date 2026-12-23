"use client";

import { localeOf } from "../words/locales.ts";
import "../styles/index.css";

// For an error in the layout itself, such as a database that does not answer. It replaces the whole document, so it can
// use nothing from there. These sentences are the same as `broken` and `problems.internal` in the words files.
const words = {
  en: ["This page didn't load", "Something went wrong on our side. Try again in a moment.", "Try again"],
  hu: ["Ez az oldal nem töltődött be", "Nálunk romlott el valami. Próbáld újra egy kicsit később.", "Újrapróbálás"], // hungarian
} as const;

export default function GlobalError() {
  const locale = localeOf(typeof location === "undefined" ? "/" : location.pathname);
  const [title, text, again] = words[locale];
  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <title>{title}</title>
        <main id="main" className="page section stack">
          <h1>{title}</h1>
          <p className="muted">{text}</p>
          <button className="button main" onClick={() => location.reload()}>
            {again}
          </button>
        </main>
      </body>
    </html>
  );
}
