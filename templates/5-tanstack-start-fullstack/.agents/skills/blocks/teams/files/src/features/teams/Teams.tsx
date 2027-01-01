"use client";

import { useRef } from "react";
import { Form } from "../../lib/Form.tsx";
import { useCall } from "../../lib/useCall.ts";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { localize } from "../../words/locales.ts";
import { addTeam } from "./actions.ts";
import { TeamName } from "./input.ts";

interface Props {
  teams: { id: string; name: string; role: "owner" | "member" }[];
  t: Words["teams"];
}

/** The teams of whoever is signed in, and a form for a new one. This is also where they switch between teams. */
export function Teams({ teams, t }: Props) {
  const { locale } = useLanguage();
  const call = useCall();
  const id = useRef<string>(undefined);
  const pageOf = (team: string) => localize(`/t/${team}`, locale);
  return (
    <>
      {teams.length ? (
        <ul className="stack">
          {teams.map((team) => (
            <li className="card cluster between" key={team.id}>
              <a href={pageOf(team.id)}>{team.name}</a>
              <span className="badge">{t[team.role]}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{t.list.none}</p>
      )}
      <section className="card stack">
        <h2>{t.list.new}</h2>
        <Form
          schema={TeamName}
          fields={[{ name: "name", label: t.list.name, autoComplete: "off" }]}
          send={t.list.create}
          leaves
          // The same id until we have an answer: a second try after a lost one is not a second team.
          run={({ name }) => call(() => addTeam({ id: (id.current ??= crypto.randomUUID()), name }), { leaves: true })}
          done={() => location.assign(pageOf(id.current!))}
        />
      </section>
    </>
  );
}
