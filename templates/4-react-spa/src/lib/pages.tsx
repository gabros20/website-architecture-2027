import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";

export function MissingPage() {
  return (
    <main className="page section stack" id="main" tabIndex={-1}>
      <h1>Nothing on this hook</h1>
      <p className="muted">The page moved or the address has a typo.</p>
      <Link className="button main" to="/loans">
        Go to the loans
      </Link>
    </main>
  );
}

export function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter();
  const { reset } = useQueryErrorResetBoundary();
  return (
    <main className="page section stack" id="main" tabIndex={-1}>
      <h1>This page did not load</h1>
      <p className="muted">{error instanceof Error ? error.message : "Something went wrong."}</p>
      <button
        className="button main"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        Try again
      </button>
    </main>
  );
}

export function WaitingPage() {
  return (
    <div className="page section stack" role="status" aria-label="Loading">
      <div className="skeleton" style={{ height: "3rem", width: "40%" }} />
      <div className="skeleton" style={{ height: "14rem" }} />
    </div>
  );
}
