import { useId, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { useChange } from "../../lib/useChange.tsx";
import { useWords } from "../../words/index.ts";
import { deleteMember, saveMember, type getTeam } from "./functions.ts";
import { Member } from "./member.ts";

type Data = Awaited<ReturnType<typeof getTeam>>;
type Known = Data["members"][number];
type Choice = Pick<Data, "tools" | "models">;

export function Team({ members, ...choice }: Data) {
  const t = useWords().team;
  return (
    <>
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      {members.map((member) => (
        <Card key={member.id} member={member} choice={choice} />
      ))}
      {!members.length && <p className="empty">{t.none}</p>}
      <h2>{t.add}</h2>
      <Write key={members.length} choice={choice} />
    </>
  );
}

function Card({ member, choice }: { member: Known; choice: Choice }) {
  const words = useWords();
  const t = words.team;
  const { change, off, wrong } = useChange();
  const [open, setOpen] = useState<"edit" | "sure">();
  const head = useId();
  const { id, name, about, tools } = member;
  if (open === "edit") return <Write member={member} choice={choice} close={() => setOpen(undefined)} />;
  return (
    <section className="card stack" aria-labelledby={head}>
      <h2 id={head}>{name}</h2>
      <p className="readable">{about}</p>
      <p className="small muted">{tools.map((tool) => words.chat.tools[tool] ?? tool).join(", ")}</p>
      {wrong}
      <div className="cluster small">
        {open === "sure" ? (
          <>
            {t.sure}
            <button className="button" disabled={off} onClick={() => void change(() => deleteMember({ data: id }))}>
              {t.remove}
            </button>
            <button className="button quiet" onClick={() => setOpen(undefined)}>
              {t.no}
            </button>
          </>
        ) : (
          <>
            <button className="button" disabled={off} onClick={() => setOpen("edit")}>
              {t.edit}
            </button>
            <button className="button quiet" disabled={off} aria-label={t.delete(name)} onClick={() => setOpen("sure")}>
              {t.remove}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

/** Adds a member, or changes the one it gets. */
function Write({ member, choice, close }: { member?: Known; choice: Choice; close?: () => void }) {
  const words = useWords();
  const t = words.team;
  const { change, off, wrong, fail } = useChange();
  async function save(form: HTMLFormElement) {
    const values = new FormData(form);
    const { name, about, instructions, model } = Object.fromEntries(values);
    const data = Member.safeParse({
      name,
      about,
      instructions,
      model: model || undefined,
      tools: values.getAll("tools"),
    });
    if (!data.success) fail(data.error.issues[0]!.message);
    else if (await change(() => saveMember({ data: { member: data.data, id: member?.id } }))) close?.();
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
      <Field label={t.name}>
        {(field) => <input {...field} className="input" name="name" defaultValue={member?.name} autoComplete="off" />}
      </Field>
      <Field label={t.about}>
        {(field) => <textarea {...field} className="input" name="about" rows={2} defaultValue={member?.about} />}
      </Field>
      <Field label={t.instructions}>
        {(field) => (
          <textarea {...field} className="input" name="instructions" rows={6} defaultValue={member?.instructions} />
        )}
      </Field>
      <fieldset className="stack">
        <legend>{t.tools}</legend>
        <div className="cluster small">
          {choice.tools.map((tool) => (
            <label key={tool} className="cluster">
              <input
                type="checkbox"
                name="tools"
                value={tool}
                defaultChecked={
                  member ? member.tools.includes(tool) : tool.startsWith("search") || tool.startsWith("read")
                }
              />
              {words.chat.tools[tool] ?? tool}
            </label>
          ))}
        </div>
        <p className="small muted">{t.toolsHint}</p>
      </fieldset>
      {choice.models.length > 1 && (
        <Field label={t.model}>
          {(field) => (
            <select {...field} className="input" name="model" defaultValue={member?.model ?? ""}>
              <option value="">{t.same}</option>
              {choice.models.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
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
