import { useState } from "react";
import { useReady } from "../../lib/ready.ts";
import { useChange } from "../../lib/useChange.tsx";
import { useWords } from "../../words/index.ts";
import { disconnectApp, type getApps, type getAsking } from "./functions.ts";

/** The question whether an app gets in. `ask` is its signed request, which goes back as it came. */
export function Allow({ app, ask }: { app: NonNullable<Awaited<ReturnType<typeof getAsking>>>; ask: string }) {
  const t = useWords().apps;
  const { change, off, wrong } = useChange();
  const [left, setLeft] = useState(false);
  const decide = (accept: boolean) =>
    void change(async () => {
      const answer = await fetch("/api/auth/oauth2/consent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ accept, oauth_query: ask }),
      });
      const { url } = (await answer.json().catch(() => ({}))) as { url?: string };
      if (!answer.ok || !url) throw new Error("appExpired");
      setLeft(true);
      location.assign(url);
    });
  return (
    <section className="card stack allow">
      <h1>{t.wants(app.name)}</h1>
      <p>{t.from(app.host)}</p>
      <p>{t.may}</p>
      <ul>
        {t.rights.map((right) => (
          <li key={right}>{right}</li>
        ))}
      </ul>
      <p>{t.mayNot}</p>
      <p className="small muted">{app.here ? t.here : t.back(app.back)}</p>
      {wrong}
      {left && <p role="status">{t.left}</p>}
      <p className="cluster">
        <button className="button main" disabled={off || left} onClick={() => decide(true)}>
          {t.yes}
        </button>
        <button className="button" disabled={off || left} onClick={() => decide(false)}>
          {t.no}
        </button>
      </p>
    </section>
  );
}

/** Which apps are in, and how to add one. */
export function Apps({ address, site, apps }: NonNullable<Awaited<ReturnType<typeof getApps>>>) {
  const words = useWords();
  const t = words.apps;
  const { change, off, wrong } = useChange();
  // The server can't know the visitor's time zone.
  const zone = useReady() ? {} : { timeZone: "UTC" };
  const day = new Intl.DateTimeFormat(words.intl, { dateStyle: "medium", ...zone });
  return (
    <section className="card stack" aria-labelledby="apps">
      <h2 id="apps">{t.title}</h2>
      <p>{t.lead}</p>
      <p>
        <code className="address">{address}</code>
      </p>
      <p className="small muted">
        {t.agents} <code className="address">{site}</code>
      </p>
      {wrong}
      {apps.length > 0 && (
        <ul className="files">
          {apps.map(({ id, name, host, since }) => (
            <li key={id} className="cluster between">
              <div className="stack">
                <strong>{name}</strong>
                <p className="small muted">{t.since(host, day.format(since))}</p>
              </div>
              <button
                className="button small"
                disabled={off}
                aria-label={t.remove(name)}
                onClick={() => void change(() => disconnectApp({ data: id }))}
              >
                {words.connections.yes}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
