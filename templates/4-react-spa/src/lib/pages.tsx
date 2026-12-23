import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { home } from "./home.ts";
import { LanguageSwitch } from "./LanguageSwitch.tsx";
import { problem } from "./problem.ts";
import { useWords } from "../words/index.ts";

export function MissingPage() {
  const words = useWords();
  return (
    <main className="page section stack" id="main" tabIndex={-1}>
      <h1>{words.missing.title}</h1>
      <p className="muted">{words.missing.text}</p>
      <Link className="button main" to={home}>
        {words.missing.back}
      </Link>
      <LanguageSwitch />
    </main>
  );
}

export function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter();
  const words = useWords();
  const { reset } = useQueryErrorResetBoundary();
  return (
    <main className="page section stack" id="main" tabIndex={-1}>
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
      <LanguageSwitch />
    </main>
  );
}

export function WaitingPage() {
  const words = useWords();
  return (
    <div className="page section stack" role="status" aria-label={words.loading}>
      <div className="skeleton" style={{ height: "3rem", width: "40%" }} />
      <div className="skeleton" style={{ height: "14rem" }} />
    </div>
  );
}
