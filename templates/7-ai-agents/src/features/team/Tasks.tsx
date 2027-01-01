import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useWords } from "../../words/index.ts";
import { Markdown } from "../chat/Markdown.tsx";
import { getHelpers, type getPlans } from "./functions.ts";

export type Plan = Awaited<ReturnType<typeof getPlans>>["plans"][number];
type Task = Plan["tasks"][number];

/** The state of a task in a word, with the color of its badge. */
function badgeOf(status: Task["status"]) {
  if (!status) return { state: "next", color: "" } as const;
  if (status === "done") return { state: "done", color: "success" } as const;
  if (status === "waiting") return { state: "waiting", color: "warning" } as const;
  if (status === "working" || status === "away" || status === "stopped") return { state: status, color: "" } as const;
  return { state: "failed", color: "danger" } as const;
}

/** Tasks with their state. Each one leads to the conversation of its helper, where one can read, answer and stop. */
export function Tasks({ tasks, whole }: { tasks: Task[]; whole?: boolean }) {
  const t = useWords().team;
  return (
    <ol className="stack tasks">
      {tasks.map((task) => {
        const { state, color } = badgeOf(task.status);
        return (
          <li key={task.place} className="stack">
            <p className="cluster">
              <strong>
                {task.place}. {task.title}
              </strong>
              <span className={`badge ${color}`}>{t.states[state]}</span>
              <span className="small muted">
                {task.member ?? t.plain}
                {!!task.after.length && `, ${t.plans.after(task.after.join(", "))}`}
              </span>
              {task.threadId && (
                <Link
                  className="small"
                  to="/chat/$id"
                  params={{ id: task.threadId }}
                  aria-label={`${t.open}: ${task.title}`}
                >
                  {t.open}
                </Link>
              )}
            </p>
            {whole && (
              <details open={!task.status}>
                <summary>{t.plans.task}</summary>
                <p className="task">{task.text}</p>
              </details>
            )}
            {whole && task.answer && (
              <details>
                <summary>{t.plans.answer}</summary>
                <div className="answer stack">
                  <Markdown text={task.answer} />
                </div>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** How often the page looks how far the helpers are. */
const EVERY = 2_000;

/** Looks now, and while `on` again and again. Never twice at the same time, and after the first time only while somebody
 * sees the page. */
export function useRepeat(look: (() => Promise<unknown>) | undefined, on = true) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = !look;
    async function again(isFirst = false) {
      if (isFirst || !document.hidden) await look!().catch(() => {});
      if (!gone && on) timer = setTimeout(() => void again(), EVERY);
    }
    if (look) timer = setTimeout(() => void again(true));
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [on, look]);
}

/** The helpers of one call, inside the answer that sent them. */
export function Helpers({ run, call, over }: { run: string; call: string; over: boolean }) {
  const t = useWords().team;
  const [plan, setPlan] = useState<Plan>();
  const look = useCallback(async () => setPlan(await getHelpers({ data: { run, call } })), [run, call]);
  useRepeat(look, !over);
  return (
    <section className="card stack" aria-label={t.helpers}>
      {plan ? <Tasks tasks={plan.tasks} /> : <p className="muted">{t.helpers}</p>}
    </section>
  );
}
