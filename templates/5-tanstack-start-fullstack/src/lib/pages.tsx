import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";

export function MissingPage() {
  return (
    <div className="page section stack">
      <h1>Nothing on this hook</h1>
      <p className="muted">The page moved or the address has a typo.</p>
      <Link className="button main" to="/">
        See all tools
      </Link>
    </div>
  );
}

export function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="page section stack">
      <h1>This page did not load</h1>
      <p className="muted">{error instanceof Error ? error.message : "Something went wrong."}</p>
      <button className="button main" onClick={() => void router.invalidate()}>
        Try again
      </button>
    </div>
  );
}
