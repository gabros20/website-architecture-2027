import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { LanguageSwitch } from "../lib/LanguageSwitch.tsx";
import { useWords } from "../lib/words/index.ts";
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
  const words = useWords();

  async function leave() {
    await signOut();
    await navigate({ to: "/login" });
    client.clear();
  }

  return (
    <>
      <a className="skip" href="#main">
        {words.skip}
      </a>
      <header className="page bar">
        <Link className="brand" to="/">
          <Mark />
          {words.brand}
        </Link>
        <nav aria-label={words.menu}>
          <Link to="/loans">{words.loans.title}</Link>
          <Link to="/tools">{words.tools.title}</Link>
        </nav>
        <button className="button quiet" onClick={() => void leave()}>
          {words.signOut}
          <span className="sr"> {session.name}</span>
        </button>
        <LanguageSwitch />
      </header>
      <main className="page desk stack" id="main" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
}
