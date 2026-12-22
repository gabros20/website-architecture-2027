import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { Mark } from "../lib/Mark.tsx";
import { sessionQuery, signOut } from "../features/session/api.ts";

/** Everything under _staff/ needs a login. This only decides what to show: the API checks every request itself. */
export const Route = createFileRoute("/_staff")({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.ensureQueryData(sessionQuery);
    if (!session) throw redirect({ to: "/login", search: { next: location.href } });
    return { session };
  },
  component: Staff,
});

function Staff() {
  const { session } = Route.useRouteContext();
  const client = useQueryClient();
  const navigate = useNavigate();

  async function leave() {
    await signOut();
    await navigate({ to: "/login" });
    client.clear();
  }

  return (
    <>
      <a className="skip" href="#main">
        Skip to the content
      </a>
      <header className="page bar">
        <Link className="brand" to="/">
          <Mark />
          Print studio
        </Link>
        <nav aria-label="Main">
          <Link to="/loans">Loans</Link>
          <Link to="/tools">Machines</Link>
        </nav>
        <button className="button quiet" onClick={() => void leave()}>
          Sign out<span className="sr"> {session.name}</span>
        </button>
      </header>
      <main className="page desk stack" id="main" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
}
