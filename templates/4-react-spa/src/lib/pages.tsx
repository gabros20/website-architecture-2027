import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { createContext, use, type ReactNode } from "react";
import { home } from "./home.ts";
import { LanguageSwitch } from "./LanguageSwitch.tsx";
import { problem } from "./problem.ts";
import { useWords } from "../words/index.ts";

/** True below the menu of the app. A page has one <main>, and there it is around this already. */
export const InApp = createContext(false);

function Page({ children }: { children: ReactNode }) {
  if (use(InApp)) return children;
  return (
    <main className="page section stack" id="main" tabIndex={-1}>
      {children}
      <LanguageSwitch />
    </main>
  );
}

export function MissingPage() {
  const words = useWords();
  return (
    <Page>
      <h1>{words.missing.title}</h1>
      <p className="muted">{words.missing.text}</p>
      <Link className="button main" to={home}>
        {words.missing.back}
      </Link>
    </Page>
  );
}

export function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter();
  const words = useWords();
  const { reset } = useQueryErrorResetBoundary();
  return (
    <Page>
      <h1>{words.failed.title}</h1>
      <p className="muted">{problem(error, words.errors)}</p>
      <button
        className="button main"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        {words.failed.again}
      </button>
    </Page>
  );
}
