import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { States } from "../src/lib/state.ts";
import type { Words } from "../src/words/index.ts";
import { delocalize, type Locale, localeOf, localize, names } from "../src/words/locales.ts";

/** Runs in the browser, for `bun run states`. Without a name in the address it lists everything that there is. */
export function show(all: Record<string, States>, languages: Record<Locale, Words>) {
  const locale = localeOf(location.pathname);
  const words = languages[locale];
  // The stand-ins in states.ts read it.
  Object.assign(globalThis, { shown: { locale, words } });
  document.documentElement.lang = locale;
  const path = delocalize(location.pathname);
  const name = path.slice(1);
  const states = all[name];
  document.title = name || "States";
  createRoot(document.querySelector("#root")!).render(
    <StrictMode>
      <header className="page bar">
        <a className="brand" href={localize("/", locale)}>
          States
        </a>
        {Object.entries(names).map(([other, its]) => (
          <a key={other} href={localize(path, other as Locale)} hrefLang={other} lang={other}>
            {its}
          </a>
        ))}
      </header>
      <main className="page section stack">
        <h1>{document.title}</h1>
        {states ? (
          Object.entries(states(words)).map(([title, state]) => (
            <section className="stack" aria-label={title} key={title}>
              <p className="muted small">{title}</p>
              {state}
              <hr />
            </section>
          ))
        ) : (
          <ul className="stack">
            {Object.entries(all).map(([one, its]) => (
              <li key={one}>
                <a href={localize(`/${one}`, locale)}>{one}</a>{" "}
                <span className="muted">{Object.keys(its(words)).join(" · ")}</span>
              </li>
            ))}
          </ul>
        )}
      </main>
    </StrictMode>,
  );
}
