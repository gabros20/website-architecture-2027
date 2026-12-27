import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { home } from "../lib/home.ts";
import { LanguageSwitch } from "../lib/LanguageSwitch.tsx";
import { Mark } from "../lib/Mark.tsx";
import { InApp } from "../lib/pages.tsx";
import { problem } from "../lib/problem.ts";
import { useWords } from "../words/index.ts";
import { sessionQuery, signOut } from "../features/session/api.ts";

/** Everything under _signed-in/ needs a login. This only decides what to show: the API checks every request itself. */
export const Route = createFileRoute("/_signed-in")({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.ensureQueryData({ ...sessionQuery, revalidateIfStale: true });
    if (!session) throw redirect({ to: "/login", search: { next: location.href } });
    return { session };
  },
  component: SignedIn,
});

function SignedIn() {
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
          <Link to={home}>{words.start}</Link>
          {/* example:start */}
          <Link to="/tools">{words.tools.title}</Link>
          {/* example:end */}
        </nav>
        <button className="button quiet" disabled={leave.isPending} onClick={() => leave.mutate()}>
          {words.signOut}
          <span className="sr"> {session.name}</span>
        </button>
        <LanguageSwitch />
      </header>
      {/* Somebody at a shared computer has to know that they are still signed in. */}
      {leave.isError && (
        <p className="page notice danger" role="alert">
          {problem(leave.error, words.errors)}
        </p>
      )}
      <main className="page app stack" id="main" tabIndex={-1}>
        <InApp value={true}>
          <Outlet />
        </InApp>
      </main>
    </>
  );
}
