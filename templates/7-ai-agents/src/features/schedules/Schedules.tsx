import { Link, useRouter } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { useChange } from "../../lib/useChange.tsx";
import { useWords } from "../../words/index.ts";
import { changeSchedule, getSchedules, saveSchedule } from "./functions.ts";
import { Task } from "./task.ts";
import { Plan, Repeat } from "./when.ts";

type All = Awaited<ReturnType<typeof getSchedules>>;
type Known = All["schedules"][number];

export function Schedules({ schedules, mailWorks }: All) {
  const t = useWords().schedules;
  const drafts = schedules.filter((s) => s.state === "draft");
  const known = schedules.filter((s) => s.state !== "draft");
  return (
    <>
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      {!!drafts.length && (
        <>
          <h2>{t.drafts}</h2>
          <p className="small muted readable">{t.drafted}</p>
          {drafts.map((schedule) => (
            <section key={schedule.id} className="card stack" aria-label={schedule.title}>
              {schedule.strangers && <p className="notice small">{t.strangers}</p>}
              <Write schedule={schedule} mailWorks={mailWorks} />
            </section>
          ))}
        </>
      )}
      <h2>{t.yours}</h2>
      {known.map((schedule) => (
        <Card key={schedule.id} schedule={schedule} mailWorks={mailWorks} />
      ))}
      {!known.length && <p className="empty">{t.none}</p>}
      <h2>{t.add}</h2>
      <div className="card">
        <Write key={schedules.length} mailWorks={mailWorks} />
      </div>
      <p className="small muted readable">{t.rights}</p>
    </>
  );
}

function Card({ schedule, mailWorks }: { schedule: Known; mailWorks: boolean }) {
  const words = useWords();
  const t = words.schedules;
  const { change, off, wrong } = useChange();
  const [open, setOpen] = useState<"edit" | "sure">();
  const heading = useId();
  const { id, title, question, repeat, time, zone, state, next, threadId, status } = schedule;
  const to = (what: "pause" | "resume" | "delete") => () =>
    void change(() => changeSchedule({ data: { id, to: what } }));
  return (
    <section className="card stack" aria-labelledby={heading}>
      <h3 id={heading}>{title}</h3>
      {open === "edit" ? (
        <Write schedule={schedule} mailWorks={mailWorks} close={() => setOpen(undefined)} />
      ) : (
        <>
          <p className="readable">{question}</p>
          <p className="cluster small">
            <span className={state === "on" ? "badge success" : "badge"}>{t.states[state]}</span>
            <span>{`${t.repeats[repeat]}, ${time} (${zone})`}</span>
            {next && <span>{t.next(dateOf(next, words.intl, zone))}</span>}
          </p>
          {state === "failing" && <p className="notice small">{t.failing}</p>}
          {status === "waiting" && <p className="notice small">{t.waits}</p>}
          {wrong}
          <div className="cluster small">
            {open === "sure" ? (
              <>
                {t.sure}
                <button className="button" disabled={off} onClick={to("delete")}>
                  {t.remove}
                </button>
                <button className="button quiet" onClick={() => setOpen(undefined)}>
                  {t.no}
                </button>
              </>
            ) : (
              <>
                {state === "on" && (
                  <button className="button" disabled={off} onClick={to("pause")}>
                    {t.pause}
                  </button>
                )}
                {(state === "paused" || state === "failing") && (
                  <button className="button" disabled={off} onClick={to("resume")}>
                    {t.resume}
                  </button>
                )}
                <button className="button quiet" disabled={off} onClick={() => setOpen("edit")}>
                  {t.edit}
                </button>
                <button className="button quiet" disabled={off} onClick={() => setOpen("sure")}>
                  {t.remove}
                </button>
                {threadId && (
                  <Link to="/chat/$id" params={{ id: threadId }}>
                    {t.last}
                  </Link>
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}

const dateOf = (at: Date, language: string, timeZone: string) =>
  new Intl.DateTimeFormat(language, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(at);

/** Makes a new one, changes one, or switches a proposal on. The browser knows the time zone, the assistant doesn't. */
function Write({ schedule, mailWorks, close }: { schedule?: Known; mailWorks: boolean; close?: () => void }) {
  const t = useWords().schedules;
  const { locale } = useRouter().options.context;
  const { change, off, wrong, fail } = useChange();
  const draft = schedule?.state === "draft";
  async function save(form: HTMLFormElement) {
    const { mail, ...given } = Object.fromEntries(new FormData(form));
    const all = { ...given, mail: mail === "on" };
    const [task, plan] = [Task.safeParse(all), Plan.safeParse(all)];
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!task.success) fail(task.error.issues[0]!.message);
    else if (!plan.success) fail(plan.error.issues[0]!.message);
    else {
      const data = { id: schedule?.id, ...task.data, ...plan.data, zone, locale };
      if (await change(() => saveSchedule({ data }))) close?.();
    }
  }
  return (
    <form
      className="stack"
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save(event.currentTarget);
      }}
    >
      {wrong}
      <Field label={t.name}>
        {(field) => (
          <input {...field} className="input" name="title" defaultValue={schedule?.title} autoComplete="off" />
        )}
      </Field>
      <Field label={t.task}>
        {(field) => (
          <>
            <textarea {...field} className="input" name="question" rows={4} defaultValue={schedule?.question} />
            <p className="hint">{t.hint}</p>
          </>
        )}
      </Field>
      <div className="cluster when">
        <Field label={t.start}>
          {(field) => <input {...field} className="input" name="start" type="date" defaultValue={schedule?.start} />}
        </Field>
        <Field label={t.time}>
          {(field) => (
            <input {...field} className="input" name="time" type="time" defaultValue={schedule?.time ?? "08:00"} />
          )}
        </Field>
        <Field label={t.repeat}>
          {(field) => (
            <select {...field} className="input" name="repeat" defaultValue={schedule?.repeat ?? "once"}>
              {Repeat.options.map((repeat) => (
                <option key={repeat} value={repeat}>
                  {t.repeats[repeat]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {mailWorks && (
        <label className="cluster small">
          <input type="checkbox" name="mail" defaultChecked={schedule?.mail ?? true} />
          {t.mail}
        </label>
      )}
      <p className="cluster">
        <button className="button main" disabled={off}>
          {draft ? t.on : t.save}
        </button>
        {draft && (
          <button
            type="button"
            className="button quiet"
            disabled={off}
            onClick={() => void change(() => changeSchedule({ data: { id: schedule.id, to: "delete" } }))}
          >
            {t.remove}
          </button>
        )}
        {close && (
          <button type="button" className="button quiet" onClick={close}>
            {t.cancel}
          </button>
        )}
      </p>
    </form>
  );
}
