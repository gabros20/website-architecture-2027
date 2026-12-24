import { Link, useRouter } from "@tanstack/react-router";
import { useCallback, useId, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { useChange } from "../../lib/useChange.tsx";
import { useWords } from "../../words/index.ts";
import { DOLLAR } from "../usage/cost.ts";
import { addTask, changePlan } from "./functions.ts";
import { Tasks, useRepeat, type Plan } from "./Tasks.tsx";
import { Task } from "./member.ts";

export function Plans({ plans, names }: { plans: Plan[]; names: string[] }) {
  const t = useWords().team.plans;
  const router = useRouter();
  const look = useCallback(() => router.invalidate(), [router]);
  useRepeat(plans.some((plan) => plan.state === "on") ? look : undefined);
  return (
    <>
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      {plans.map((plan) => (
        <Card key={plan.id} plan={plan} />
      ))}
      {!plans.length && <p className="empty">{t.none}</p>}
      <h2>{t.add}</h2>
      <Add key={plans[0]?.id} names={names} />
    </>
  );
}

function Card({ plan: { id, title, state, threadId, tasks, cost } }: { plan: Plan }) {
  const words = useWords();
  const t = words.team;
  const { change, off, wrong } = useChange();
  const [sure, setSure] = useState(false);
  const head = useId();
  const dollars = new Intl.NumberFormat(words.intl, { style: "currency", currency: "USD", minimumFractionDigits: 4 });
  const to = (what: "start" | "stop" | "delete") => () => void change(() => changePlan({ data: { id, to: what } }));
  const left = state === "over" && tasks.some((task) => task.status !== "done");
  return (
    <section className="card stack" aria-labelledby={head}>
      <h2 id={head} className="cluster">
        {title}{" "}
        <span className={`badge ${state === "over" && !left ? "success" : ""}`}>
          {left ? t.plans.left : t.plans[state]}
        </span>
      </h2>
      {state === "draft" && <p className="small muted readable">{t.plans.drafted}</p>}
      <Tasks tasks={tasks} whole />
      {cost > 0 && (
        <p className="small muted">
          {t.cost}: {dollars.format(cost / DOLLAR)}
        </p>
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
            {state === "draft" && (
              <button className="button main" disabled={off} onClick={to("start")}>
                {t.plans.start}
              </button>
            )}
            {left && (
              <button className="button" disabled={off} onClick={to("start")}>
                {t.plans.again}
              </button>
            )}
            {state === "on" && (
              <button className="button" disabled={off} onClick={to("stop")}>
                {t.plans.stop}
              </button>
            )}
            <button className="button quiet" disabled={off} aria-label={t.delete(title)} onClick={() => setSure(true)}>
              {t.remove}
            </button>
            {threadId && (
              <Link to="/chat/$id" params={{ id: threadId }}>
                {t.plans.conversation}
              </Link>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** One task for one helper. */
function Add({ names }: { names: string[] }) {
  const t = useWords().team;
  const { change, off, wrong, fail } = useChange();
  async function save(form: HTMLFormElement) {
    const { to, ...given } = Object.fromEntries(new FormData(form));
    const data = Task.safeParse({ ...given, to: to || undefined });
    if (data.success) await change(() => addTask({ data: data.data }));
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
      <Field label={t.plans.name}>
        {(field) => <input {...field} className="input" name="title" autoComplete="off" />}
      </Field>
      <Field label={t.plans.text}>
        {(field) => <textarea {...field} className="input" name="task" rows={5} maxLength={8_000} />}
      </Field>
      <p className="small muted">{t.plans.textHint}</p>
      {!!names.length && (
        <Field label={t.plans.who}>
          {(field) => (
            <select {...field} className="input" name="to">
              <option value="">{t.plain}</option>
              {names.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          )}
        </Field>
      )}
      <p>
        <button className="button main" disabled={off}>
          {t.plans.begin}
        </button>
      </p>
    </form>
  );
}
