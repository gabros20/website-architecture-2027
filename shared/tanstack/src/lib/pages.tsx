import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { problem, useWords } from "../words/index.ts";

export function MissingPage() {
  const words = useWords();
  return (
    <div className="page section stack">
      <h1>{words.missing.title}</h1>
      <p className="muted">{words.missing.text}</p>
      <Link className="button main" to="/">
        {words.missing.back}
      </Link>
    </div>
  );
}

export function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter();
  const words = useWords();
  return (
    <div className="page section stack">
      <h1>{words.broken.title}</h1>
      <p className="muted">{problem(words, error)}</p>
      <button className="button main" onClick={() => void router.invalidate()}>
        {words.broken.again}
      </button>
    </div>
  );
}
