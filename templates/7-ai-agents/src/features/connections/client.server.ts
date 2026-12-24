import { auth, createMCPClient, type MCPClient, type OAuthClientProvider } from "@ai-sdk/mcp";
import { and, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { outside } from "../../server/outside.server.ts";
import { seal, unseal } from "../../server/seal.server.ts";
import { connections } from "./tables.server.ts";

export type Connection = typeof connections.$inferSelect;
type Give<Name extends "tokens" | "clientInformation"> = NonNullable<Awaited<ReturnType<OAuthClientProvider[Name]>>>;

/** What we know to get in. */
export interface Secret {
  /** A key that the person gave us. Then there is no login. */
  token?: string | undefined;
  client?: Give<"clientInformation"> | undefined;
  tokens?: Give<"tokens"> | undefined;
  /** Of a login that is on its way. */
  state?: string | undefined;
  verifier?: string | undefined;
  /** The page to come back to. */
  back?: string | undefined;
}

const owner = ({ id, userId }: Pick<Connection, "id" | "userId">) => `${userId}:${id}`;
export const sealed = (row: Pick<Connection, "id" | "userId">, secret: Secret) => seal(secret, owner(row));
export const opened = (row: Connection): Secret => unseal(row.secret, owner(row)) ?? {};

/** Changes the secret as it is now: another server may have renewed the login in the meantime. */
export const changeSecret = (db: Db, row: Connection, change: (now: Secret) => Secret) =>
  db.transaction(async (tx) => {
    const mine = and(eq(connections.id, row.id), eq(connections.userId, row.userId));
    const [now] = await tx.select().from(connections).where(mine).for("update");
    if (now)
      await tx
        .update(connections)
        .set({ secret: sealed(now, change(opened(now))) })
        .where(mine);
  });

const readSecret = async (db: Db, row: Connection) => {
  const [now] = await db.select().from(connections).where(eq(connections.id, row.id));
  return now ? opened(now) : {};
};

type Fetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** Renewals of the last moments. */
const renewals = new Map<string, Promise<Response>>();

/** The library fetches through this, also the addresses that a service gives us for its login. */
const guarded: Fetch = async (input, init = {}) => {
  const url = input instanceof Request ? input.url : String(input);
  const body = init.body == null ? undefined : String(init.body as string | URLSearchParams);
  const wanted = { method: init.method, headers: init.headers, body };
  if (!body?.includes("grant_type=refresh_token")) return outside(url, { ...wanted, signal: init.signal });
  // A login can often be renewed only once, and a service that sees it twice may think it was stolen. So calls that
  // run at the same time share one renewal.
  const key = `${url} ${body}`;
  let renewal = renewals.get(key);
  if (!renewal) {
    renewal = outside(url, wanted).then(
      async (r) => new Response(await r.text(), { status: r.status, headers: r.headers }),
    );
    renewals.set(key, renewal);
    setTimeout(() => renewals.delete(key), 30_000).unref();
  }
  return (await renewal).clone();
};

export const returnTo = () => `${env().SITE_URL}/api/connections`;

/** Keeps the login of a person at a service. `go` is where they have to log in. */
function loginOf(db: Db, row: Connection) {
  const save = (part: Secret) => changeSecret(db, row, (now) => ({ ...now, ...part }));
  const login: OAuthClientProvider & { go?: string } = {
    redirectUrl: returnTo(),
    clientMetadata: {
      client_name: new URL(env().SITE_URL).host,
      redirect_uris: [returnTo()],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    tokens: async () => (await readSecret(db, row)).tokens,
    saveTokens: (tokens) => save({ tokens, state: undefined, verifier: undefined }),
    clientInformation: async () => (await readSecret(db, row)).client,
    saveClientInformation: (client) => save({ client }),
    isClientInformationDynamicallyRegistered: () => true,
    state: () => crypto.randomUUID(),
    saveState: (state) => save({ state }),
    storedState: async () => (await readSecret(db, row)).state,
    saveCodeVerifier: (verifier) => save({ verifier }),
    codeVerifier: async () => (await readSecret(db, row)).verifier ?? "",
    redirectToAuthorization: (url) => {
      // It comes from the service, and the browser of the person will open it.
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Not a web address");
      login.go = url.href;
    },
    invalidateCredentials: (scope, context) =>
      changeSecret(db, row, (now) => {
        // Two calls at the same time: the other one has already renewed it.
        const other = context && now.tokens?.access_token !== context.tokens.access_token;
        if (scope === "tokens" && other) return now;
        const { client, tokens, verifier, ...rest } = now;
        return {
          ...rest,
          ...(scope !== "all" && scope !== "client" && { client }),
          ...(scope !== "all" && scope !== "tokens" && { tokens }),
          ...(scope !== "all" && scope !== "verifier" && { verifier }),
        };
      }),
  };
  return login;
}

/** The service wants to know who is there. `go` is its login, if it has one that works without a key. */
export class SignIn extends Error {
  constructor(readonly go?: string) {
    super("Sign in first");
  }
}

/** Connects, does one thing, and lets go. The service keeps nothing open for us. */
export async function reach<T>(db: Db, row: Connection, signal: AbortSignal, run: (client: MCPClient) => Promise<T>) {
  const { token } = opened(row);
  const login = token ? undefined : loginOf(db, row);
  let closed = false;
  const fetch: Fetch = async (input, init) => {
    const response = await guarded(input, init);
    if (response.status === 401) closed = true;
    return response;
  };
  let client: MCPClient | undefined;
  try {
    client = await createMCPClient({
      clientName: "site",
      transport: {
        type: "http",
        url: row.url,
        fetch: fetch as typeof globalThis.fetch,
        ...(token && { headers: { Authorization: `Bearer ${token}` } }),
        ...(login && { authProvider: login }),
      },
      initializationOptions: { signal },
      onUncaughtError: () => {},
    });
    return await run(client);
  } catch (error) {
    signal.throwIfAborted();
    if (login?.go) throw new SignIn(login.go);
    throw closed ? new SignIn() : error;
  } finally {
    await client?.close().catch(() => {});
  }
}

/** The person comes back from the login of a service with a code. */
export const finishLogin = (db: Db, row: Connection, answer: URLSearchParams) =>
  auth(loginOf(db, row), {
    serverUrl: row.url,
    authorizationCode: answer.get("code") ?? "",
    callbackState: answer.get("state") ?? "",
    ...(answer.has("iss") && { callbackIssuer: answer.get("iss")! }),
    fetchFn: guarded as typeof globalThis.fetch,
  });
