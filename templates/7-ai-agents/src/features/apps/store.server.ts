import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { mayAct } from "../account/acting.server.ts";
import { oauthAccessToken, oauthClient, oauthConsent, oauthRefreshToken } from "./tables.server.ts";

const hostOf = (address: string) => (URL.canParse(address) ? new URL(address).host : "");

/** The app behind a request for access. `host` is where it really comes from: its name it chose itself. */
export async function askingOf(db: Db, ask: string) {
  const query = new URLSearchParams(ask);
  const [app] = await db
    .select({ name: oauthClient.name, id: oauthClient.clientId })
    .from(oauthClient)
    .where(eq(oauthClient.clientId, query.get("client_id") ?? ""));
  if (!app) return undefined;
  const back = hostOf(query.get("redirect_uri") ?? "");
  const host = hostOf(app.id);
  const here = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(back);
  return { name: app.name ?? host, host, back, here };
}

/** The apps that this person let in. */
export async function listApps(db: Db, userId: string) {
  const rows = await db
    .select({ id: oauthConsent.clientId, name: oauthClient.name, since: oauthConsent.createdAt })
    .from(oauthConsent)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .where(eq(oauthConsent.userId, userId))
    .orderBy(desc(oauthConsent.createdAt));
  return rows.map(({ id, name, since }) => ({ id, name: name ?? hostOf(id), host: hostOf(id), since: since! }));
}

/** Asked with each call: the login of an app is good for an hour, and "disconnect" has to work at once. */
export async function mayAsk(db: Db, userId: string, app: string, scope: string) {
  if (!(await mayAct(db, userId))) return false;
  const [row] = await db
    .select({ scopes: oauthConsent.scopes })
    .from(oauthConsent)
    .where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, app)));
  return !!row?.scopes.includes(scope);
}

/** Takes the access back from one app, or from all of them. */
export const disconnectApps = (db: Db, userId: string, app?: string) =>
  db.transaction(async (tx) => {
    for (const table of [oauthConsent, oauthAccessToken, oauthRefreshToken])
      await tx
        .delete(table)
        .where(and(eq(table.userId, userId), app === undefined ? undefined : eq(table.clientId, app)));
  });
