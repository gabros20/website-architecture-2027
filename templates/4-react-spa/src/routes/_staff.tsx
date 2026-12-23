import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { LanguageSwitch } from "../lib/LanguageSwitch.tsx";
import { Mark } from "../lib/Mark.tsx";
import { problem } from "../lib/problem.ts";
import { useWords } from "../lib/words/index.ts";
import { sessionQuery, signOut } from "../features/session/api.ts";

/** Everything under _staff/ needs a login. This only decides what to show: the API checks every request itself. */
export const Route = createFileRoute("/_staff")({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.ensureQueryData({ ...sessionQuery, revalidateIfStale: true });
    if (!session) throw redirect({ to: "/login", search: { next: location.href } });
    return { session };
  },
  component: Staff,
});

function Staff() {
  const { session } = Route.useRouteContext();
  const navigate = useNavigate();
  const words = useWords();

  const leave = useMutation({
    mutationFn: signOut,
    onSuccess: async (_answer, _input, _result, { client }) => {
      await navigate({ to: "/login" });
      client.clear();
    },
  });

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
        <button className="button quiet" disabled={leave.isPending} onClick={() => leave.mutate()}>
          {words.signOut}
          <span className="sr"> {session.name}</span>
        </button>
        <LanguageSwitch />
      </header>
      {/* Somebody at a shared computer has to know that the desk is still open. */}
      {leave.isError && (
        <p className="page notice danger" role="alert">
          {problem(leave.error, words.errors)}
        </p>
      )}
      <main className="page desk stack" id="main" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
}
