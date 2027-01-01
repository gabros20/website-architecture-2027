"use client";

import { Form } from "../../lib/Form.tsx";
import { Sure } from "../../lib/Sure.tsx";
import { useCall } from "../../lib/useCall.ts";
import { useChange } from "../../lib/useChange.tsx";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { localize } from "../../words/locales.ts";
import { Address } from "../account/account.ts";
import { deleteTeam, giveRole, inviteTo, renameTeam, takeOut, uninvite } from "./actions.ts";
import type { teamPage } from "./page.server.ts";
import { TeamName } from "./input.ts";

interface Props {
  team: NonNullable<Awaited<ReturnType<typeof teamPage>>>;
  t: Words["teams"];
}

/** Everything about one team. What only owners may do isn't there for the others, and the server refuses it too. */
export function Team({ team, t }: Props) {
  const isOwner = team.role === "owner";
  const call = useCall();
  return (
    <>
      <h1>{team.name}</h1>
      <Members team={team} t={t} />
      {isOwner && <Invited team={team} t={t} />}
      {isOwner && (
        <section className="card stack">
          <h2>{t.rename.title}</h2>
          <Form
            schema={TeamName}
            fields={[{ name: "name", label: t.rename.name, autoComplete: "off", defaultValue: team.name }]}
            send={t.rename.send}
            said={t.rename.said}
            run={({ name }) => call(() => renameTeam({ team: team.id, name }))}
          />
        </section>
      )}
      <Leave t={t.leave} run={() => takeOut({ team: team.id, user: team.me })} />
      {isOwner && <Leave t={t.remove} run={() => deleteTeam({ team: team.id })} />}
    </>
  );
}

function Members({ team, t }: Props) {
  const { change, off, wrong } = useChange();
  const other = { owner: "member", member: "owner" } as const;
  return (
    <section className="stack">
      <h2>{t.members.title}</h2>
      {wrong}
      <ul className="stack">
        {team.members.map(({ id, name, email, role }) => {
          const give = (
            <button
              type="button"
              className="button"
              disabled={off}
              onClick={() => void change(() => giveRole({ team: team.id, user: id, role: other[role] }))}
            >
              {role === "owner" ? t.members.makeMember : t.members.makeOwner}
              <span className="sr"> {name}</span>
            </button>
          );
          return (
            <li className="card cluster between" key={id}>
              <span>
                <strong>{name}</strong>
                <br />
                <span className="muted">{email}</span>
              </span>
              <span className="cluster">
                <span className="badge">{t[role]}</span>
                {id === team.me && <span className="badge success">{t.members.you}</span>}
              </span>
              {team.role === "owner" && (
                <span className="cluster">
                  {/* Leaving has a place of its own below. */}
                  {id === team.me ? (
                    give
                  ) : (
                    <Sure
                      ask={t.members.ask}
                      yes={t.members.out}
                      no={t.members.no}
                      className="button"
                      label={`${t.members.out} ${name}`}
                      off={off}
                      run={() => change(() => takeOut({ team: team.id, user: id }))}
                    >
                      {give}
                    </Sure>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Invited({ team, t }: Props) {
  const { locale } = useLanguage();
  const call = useCall();
  const { change, off, wrong } = useChange();
  const day = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const invite = (email: string) => inviteTo({ team: team.id, email, locale });
  return (
    <section className="card stack readable">
      <h2>{t.invite.title}</h2>
      {team.canInvite ? (
        <>
          <p>{t.invite.text}</p>
          <Form
            schema={Address}
            fields={[{ name: "email", label: t.invite.email, type: "email", autoComplete: "off" }]}
            send={t.invite.send}
            said={t.invite.sent}
            run={({ email }) => call(() => invite(email))}
          />
        </>
      ) : (
        <p>{t.invite.noMail}</p>
      )}
      {wrong}
      {team.invited.length > 0 && (
        <>
          <h3>{t.invited.title}</h3>
          <ul className="stack">
            {team.invited.map(({ email, expiresAt }) => (
              <li className="cluster between" key={email}>
                <span>
                  {email}{" "}
                  <span className="muted">
                    {t.invited.until} {day.format(expiresAt)}
                  </span>
                </span>
                <span className="cluster">
                  {team.canInvite && (
                    <button
                      type="button"
                      className="button"
                      disabled={off}
                      onClick={() => void change(() => invite(email))}
                    >
                      {t.invited.again}
                      <span className="sr"> {email}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="button"
                    disabled={off}
                    onClick={() => void change(() => uninvite({ team: team.id, email }))}
                  >
                    {t.invited.back}
                    <span className="sr"> {email}</span>
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** For both ways out. Afterwards there is no page of this team for them any more, so they go to the list. */
function Leave({ t, run }: { t: Words["teams"]["leave"]; run: () => ReturnType<typeof takeOut> }) {
  const { locale } = useLanguage();
  const { change, off, wrong } = useChange();
  const leave = async () => {
    if (await change(run, { leaves: true })) location.assign(localize("/teams", locale));
  };
  return (
    <section className="card stack readable">
      <h2>{t.title}</h2>
      <p>{t.text}</p>
      {wrong}
      <div className="cluster">
        <Sure ask={t.ask} yes={t.yes} no={t.no} className="button" off={off} run={leave} />
      </div>
    </section>
  );
}
