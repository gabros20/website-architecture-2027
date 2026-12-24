import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { canBuild } from "../../../features/builds/functions.ts";
import { useWords } from "../../../words/index.ts";

export const Route = createFileRoute("/_signed-in/assistant")({
  loader: () => canBuild(),
  staleTime: Infinity,
  component: Assistant,
});

/** What belongs to the assistant itself, not to one conversation. */
function Assistant() {
  const words = useWords();
  const builds = Route.useLoaderData();
  return (
    <div className="page section stack">
      <nav className="cluster tabs" aria-label={words.nav.assistant}>
        <Link to="/assistant/memory">{words.memory.title}</Link>
        <Link to="/assistant/skills">{words.skills.title}</Link>
        <Link to="/assistant/schedules">{words.schedules.title}</Link>
        <Link to="/assistant/plans">{words.team.plans.title}</Link>
        {builds && <Link to="/assistant/builds">{words.builds.title}</Link>}
        <Link to="/assistant/team">{words.team.title}</Link>
        <Link to="/assistant/runs">{words.activity.title}</Link>
        <Link to="/assistant/connections">{words.connections.title}</Link>
      </nav>
      <Outlet />
    </div>
  );
}
