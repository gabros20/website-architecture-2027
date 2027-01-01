"use client";

import { useChange } from "../../lib/useChange.tsx";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { localize } from "../../words/locales.ts";
import { joinTeam } from "./actions.ts";
import type { Invitation } from "./page.server.ts";

/** Behind the link of an invitation. A button, because programs that check mail open every link in it. */
export function Join({ invitation, t }: { invitation: Invitation; t: Words["teams"]["join"] }) {
  const { locale } = useLanguage();
  const { change, off, wrong } = useChange();
  const { state, id, team } = invitation;
  if (!team)
    return (
      <div className="card stack readable">
        <h1>{t.title}</h1>
        <p>{t[state]}</p>
        <a className="button" href={localize("/teams", locale)}>
          {t.list}
        </a>
      </div>
    );
  const page = localize(`/t/${team.id}`, locale);
  const join = async () => {
    if (await change(() => joinTeam({ invitation: id }), { leaves: true })) location.assign(page);
  };
  return (
    <div className="card stack readable">
      <h1>{t.title}</h1>
      <p>
        {t[state]} <strong>{team.name}</strong>
      </p>
      {wrong}
      {state === "in" ? (
        <a className="button main" href={page}>
          {t.go}
        </a>
      ) : (
        <button type="button" className="button main" disabled={off} onClick={() => void join()}>
          {t.send}
        </button>
      )}
    </div>
  );
}
