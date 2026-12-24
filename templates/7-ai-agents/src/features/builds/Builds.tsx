import { Link, useRouter } from "@tanstack/react-router";
import { useCallback, useId, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { useChange } from "../../lib/useChange.tsx";
import { useWords } from "../../words/index.ts";
import { useRepeat } from "../team/Tasks.tsx";
import { DOLLAR } from "../usage/cost.ts";
import { Added, Commands } from "./build.ts";
import { addBuild, changeBuild, goToGithub, saveCommands, type getBuilds } from "./functions.ts";

type Shown = Awaited<ReturnType<typeof getBuilds>>;
type Project = Shown["projects"][number];

export function Builds({ projects, builds, failed }: Shown & { failed: boolean }) {
  const t = useWords().builds;
  const router = useRouter();
  const look = useCallback(() => router.invalidate(), [router]);
  useRepeat(builds.some((build) => build.state === "working") ? look : undefined);
  const open = projects.filter((project) => project.open);
  const ready = open.filter((project) => project.check);
  return (
    <>
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      {failed && (
        <p className="notice danger" role="alert">
          {t.failed}
        </p>
      )}
      {builds.map((build) => (
        <Card key={build.id} build={build} />
      ))}
      {!!ready.length && (
        <>
          <h2>{t.add}</h2>
          <Add key={builds[0]?.id} projects={ready} />
        </>
      )}
      <h2>{t.projects}</h2>
      {!!open.length && <Settings key={open.map(({ id, check }) => id + check).join()} projects={open} />}
      <Github empty={!open.length} again={!open.length && !!projects.length} />
    </>
  );
}

const colors = { draft: "", working: "", waiting: "warning", open: "success", stuck: "danger" };

function Card({ build }: { build: Shown["builds"][number] }) {
  const { id, title, task, project, from, threadId, url, remarks, flags, state, cost } = build;
  const words = useWords();
  const t = words.builds;
  const { change, off, wrong } = useChange();
  const [sure, setSure] = useState(false);
  const head = useId();
  const dollars = new Intl.NumberFormat(words.intl, { style: "currency", currency: "USD" });
  const to = (what: "start" | "stop" | "delete") => () => void change(() => changeBuild({ data: { id, to: what } }));
  return (
    <section className="card stack" aria-labelledby={head}>
      <h2 id={head} className="cluster">
        {title} <span className={`badge ${colors[state]}`}>{t.states[state]}</span>
      </h2>
      <p className="small muted">
        {project}
        {cost > 0 && ` · ${t.cost}: ${dollars.format(cost / DOLLAR)}`}
      </p>
      {state === "draft" && <p className="small muted readable">{t.drafted}</p>}
      {state === "stuck" && <p className="small muted readable">{t.stuck}</p>}
      <details open={state === "draft"}>
        <summary>{t.task}</summary>
        <p className="task">{task}</p>
      </details>
      {state === "open" && remarks && (
        <div className="notice stack">
          <p>{t.remarks}</p>
          <p className="task">{remarks}</p>
        </div>
      )}
      {state === "open" && !!flags.length && (
        <div className="notice stack">
          <p>{t.flags}</p>
          <ul>
            {flags.map((path) => (
              <li key={path}>
                <code>{path}</code>
              </li>
            ))}
          </ul>
        </div>
      )}
      {wrong}
      <div className="cluster small">
        {sure ? (
          <>
            {t.sure}
            <button className="button" disabled={off} onClick={to("delete")}>
              {t.remove}
            </button>
            <button className="button quiet" onClick={() => setSure(false)}>
              {t.no}
            </button>
          </>
        ) : (
          <>
            {url && (
              <a className="button main" href={url} rel="noreferrer">
                {t.pull}
              </a>
            )}
            {(state === "draft" || state === "stuck") && (
              <button className="button" disabled={off} onClick={to("start")}>
                {state === "draft" ? t.start : t.again}
              </button>
            )}
            {(state === "working" || state === "waiting") && (
              <button className="button" disabled={off} onClick={to("stop")}>
                {t.stop}
              </button>
            )}
            <button className="button quiet" disabled={off} aria-label={t.delete(title)} onClick={() => setSure(true)}>
              {t.remove}
            </button>
            {threadId && (
              <Link to="/chat/$id" params={{ id: threadId }} aria-label={`${t.look}: ${title}`}>
                {t.look}
              </Link>
            )}
            {from && (
              <Link to="/chat/$id" params={{ id: from }}>
                {t.conversation}
              </Link>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function Add({ projects }: { projects: Project[] }) {
  const t = useWords().builds;
  const { change, off, wrong, fail } = useChange();
  async function save(form: HTMLFormElement) {
    const data = Added.safeParse(Object.fromEntries(new FormData(form)));
    if (data.success) await change(() => addBuild({ data: data.data }));
    else fail(data.error.issues[0]!.message);
  }
  return (
    <form
      className="card stack"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        void save(event.currentTarget);
      }}
    >
      {wrong}
      <Field label={t.project}>
        {(field) => (
          <select {...field} className="input" name="project">
            {projects.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label={t.name}>{(field) => <input {...field} className="input" name="title" autoComplete="off" />}</Field>
      <Field label={t.text}>
        {(field) => <textarea {...field} className="input" name="task" rows={6} maxLength={8_000} />}
      </Field>
      <p className="small muted">{t.textHint}</p>
      <p>
        <button className="button main" disabled={off}>
          {t.start}
        </button>
      </p>
    </form>
  );
}

/** The commands of a project. Nobody but the person decides how the work is checked. */
function Settings({ projects }: { projects: Project[] }) {
  const t = useWords().builds;
  const { change, off, wrong, fail } = useChange();
  const [id, setId] = useState((projects.find((project) => !project.check) ?? projects[0]!).id);
  const { setup, check } = projects.find((project) => project.id === id)!;
  async function save(form: HTMLFormElement) {
    const data = Commands.safeParse(Object.fromEntries(new FormData(form)));
    if (data.success) await change(() => saveCommands({ data: { id, commands: data.data } }));
    else fail(data.error.issues[0]!.message);
  }
  return (
    <form
      className="card stack"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        void save(event.currentTarget);
      }}
    >
      {wrong}
      <Field label={t.project}>
        {(field) => (
          <select {...field} className="input" value={id} onChange={(event) => setId(event.target.value)}>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label={t.setup}>
        {(field) => (
          <input
            {...field}
            key={id}
            className="input"
            name="setup"
            defaultValue={setup}
            placeholder="bun install"
            autoComplete="off"
          />
        )}
      </Field>
      <Field label={t.check}>
        {(field) => (
          <input
            {...field}
            key={id}
            className="input"
            name="check"
            defaultValue={check}
            placeholder="bun run check"
            autoComplete="off"
          />
        )}
      </Field>
      <p className="small muted readable">{t.checkHint}</p>
      <p>
        <button className="button" disabled={off}>
          {t.save}
        </button>
      </p>
    </form>
  );
}

function Github({ empty, again }: { empty: boolean; again: boolean }) {
  const t = useWords().builds;
  const { change, off, wrong } = useChange();
  const go = (where: "signIn" | "choose") => () =>
    void change(async () => location.assign(await goToGithub({ data: where })));
  return (
    <div className={empty ? "card stack" : "stack"}>
      <p className="small muted readable">{again ? t.over : t.github}</p>
      {wrong}
      <div className="cluster">
        <button className={`button ${empty ? "main" : ""}`} disabled={off} onClick={go("signIn")}>
          {t.signIn}
        </button>
        <button className="button quiet" disabled={off} onClick={go("choose")}>
          {t.choose}
        </button>
      </div>
    </div>
  );
}
