import { Link } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { useChange } from "../../lib/useChange.tsx";
import { useWords } from "../../words/index.ts";
import { Markdown } from "../chat/Markdown.tsx";
import { acceptSkill, deleteSkill, writeSkill, type getSkills } from "./functions.ts";
import { nameOf, readSkill, Skill, writeSkill as asFile } from "./skill.ts";

type Known = Awaited<ReturnType<typeof getSkills>>[number];

export function Skills({ all }: { all: Known[] }) {
  const t = useWords().skills;
  const drafts = all.filter((s) => s.state === "draft");
  const known = all.filter((s) => s.state === "active");
  return (
    <>
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      {!!drafts.length && (
        <>
          <h2>{t.drafts}</h2>
          <p className="small muted readable">{t.drafted}</p>
          {drafts.map((skill) => (
            <Card key={skill.id} skill={skill} changes={known.some((s) => s.name === skill.name)} />
          ))}
        </>
      )}
      <h2>{t.known}</h2>
      {known.map((skill) => (
        <Card key={skill.id} skill={skill} />
      ))}
      {!known.length && <p className="empty">{t.none}</p>}
      <h2>{t.add}</h2>
      <Write key={all.length} />
      <p className="small muted readable">{t.rights}</p>
    </>
  );
}

function Card({ skill, changes }: { skill: Known; changes?: boolean }) {
  const t = useWords().skills;
  const { change, off, wrong } = useChange();
  const [open, setOpen] = useState<"edit" | "sure">();
  const title = useId();
  const { id, name, description, text, state, strangers, threadId } = skill;
  if (open === "edit") return <Write skill={skill} close={() => setOpen(undefined)} />;
  return (
    <section className="card stack" aria-labelledby={title}>
      <h3 id={title}>{name}</h3>
      <p className="readable">{description}</p>
      {strangers && state === "draft" && <p className="notice small">{t.strangers}</p>}
      {changes && <p className="notice small">{t.changes}</p>}
      {/* A draft is open: nobody should switch on what they haven't seen. */}
      <details open={state === "draft"}>
        <summary>{t.steps}</summary>
        <div className="answer stack">
          <Markdown text={text} />
        </div>
      </details>
      {wrong}
      <div className="cluster small">
        {open === "sure" ? (
          <>
            {t.sure}
            <button className="button" disabled={off} onClick={() => void change(() => deleteSkill({ data: id }))}>
              {t.remove}
            </button>
            <button className="button quiet" onClick={() => setOpen(undefined)}>
              {t.no}
            </button>
          </>
        ) : (
          <>
            {state === "draft" && (
              <button
                className="button main"
                disabled={off}
                onClick={() => void change(() => acceptSkill({ data: id }))}
              >
                {t.accept}
              </button>
            )}
            <button className="button" disabled={off} onClick={() => setOpen("edit")}>
              {t.edit}
            </button>
            <button className="button quiet" disabled={off} onClick={() => download(skill)}>
              {t.download}
            </button>
            <button className="button quiet" disabled={off} aria-label={t.delete(name)} onClick={() => setOpen("sure")}>
              {t.remove}
            </button>
            {threadId && (
              <Link to="/chat/$id" params={{ id: threadId }}>
                {t.conversation}
              </Link>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function download(skill: Skill) {
  const url = URL.createObjectURL(new Blob([asFile(skill)], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "SKILL.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const empty: Skill = { name: "", description: "", text: "" };

/** Writes a new one, or changes the one it gets. What somebody saves here is switched on. */
function Write({ skill, close }: { skill?: Known; close?: () => void }) {
  const t = useWords().skills;
  const { change, off, wrong, fail } = useChange();
  const [value, setValue] = useState<Skill>(skill ?? empty);
  const file = useRef<HTMLInputElement>(null);
  const set = (key: keyof Skill) => (event: { target: { value: string } }) =>
    setValue((old) => ({ ...old, [key]: event.target.value }));
  async function save() {
    const { name, description, text } = value;
    const data = Skill.safeParse({ name: nameOf(name), description, text });
    if (!data.success) fail(data.error.issues[0]!.message);
    else if (await change(() => writeSkill({ data: { skill: data.data, instead: skill?.id } }))) close?.();
  }
  async function read(input: HTMLInputElement) {
    const found = readSkill((await input.files?.[0]?.slice(0, 200_000).text()) ?? "");
    // Choosing the same file again has to count as a change.
    input.value = "";
    if (found) setValue(found);
    fail(found ? null : "skillFile");
  }
  return (
    <form
      className="card stack"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {wrong}
      {!skill && (
        <p>
          <input ref={file} type="file" hidden accept=".md" onChange={(event) => void read(event.target)} />
          <button type="button" className="button" disabled={off} onClick={() => file.current?.click()}>
            {t.file}
          </button>
        </p>
      )}
      <Field label={t.name}>
        {(field) => <input {...field} className="input" value={value.name} onChange={set("name")} autoComplete="off" />}
      </Field>
      <Field label={t.when}>
        {(field) => (
          <textarea {...field} className="input" rows={2} value={value.description} onChange={set("description")} />
        )}
      </Field>
      <Field label={t.text}>
        {(field) => <textarea {...field} className="input" rows={10} value={value.text} onChange={set("text")} />}
      </Field>
      <p className="cluster">
        <button className="button main" disabled={off}>
          {t.save}
        </button>
        {close && (
          <button type="button" className="button quiet" onClick={close}>
            {t.cancel}
          </button>
        )}
      </p>
    </form>
  );
}
