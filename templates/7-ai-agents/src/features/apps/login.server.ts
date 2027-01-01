import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import type { BetterAuthPlugin } from "better-auth";
import { symmetricDecrypt } from "better-auth/crypto";
import { type Jwk, jwt, type JwtOptions } from "better-auth/plugins";
import { env } from "../../server/env.server.ts";
import { outside } from "../../server/outside.server.ts";

/** What an app asks for. The second one lets it stay connected longer than an hour. */
export const ACCESS = "assistant";
const SCOPES = [ACCESS, "offline_access"];

/** Other apps can use the assistant only when APPS=on. */
export const appsMayAsk = () => env().APPS === "on";
/** The address that people give to their app. */
export const ourMcp = () => `${env().SITE_URL}/api/mcp`;
/** The address for the screens of others, over AG-UI. */
export const ourScreen = () => `${env().SITE_URL}/api/screen`;
/** The address for agents of others, over A2A. */
export const ourAgent = () => `${env().SITE_URL}/api/agent`;

/** The keys for signing that today's BETTER_AUTH_SECRET opens. Another one was made before the secret changed: it could sign
 * nothing and would stop every login, and whoever has the old secret could still sign with it. Without any the package
 * makes a new one. */
const ourKeys: JwtOptions["adapter"] = {
  async getJwks({ context: { adapter, secretConfig: key } }) {
    const all = await adapter.findMany<Jwk>({ model: "jwks" });
    const opens = await Promise.all(
      all.map(({ privateKey }) =>
        symmetricDecrypt({ key, data: JSON.parse(privateKey) as string }).then(
          () => true,
          () => false,
        ),
      ),
    );
    return all.filter((_, at) => opens[at]);
  },
};

/**
 * Lets an app log in for a person, the way MCP describes it. An app is known by an address of its own where it says who
 * it is. We open that address the same guarded way as every other one, so nobody can send us into our own network.
 */
export const appLogin = (open: typeof outside = outside): BetterAuthPlugin[] =>
  appsMayAsk()
    ? [
        jwt({ adapter: ourKeys }),
        mcp({
          loginPage: "/allow",
          consentPage: "/allow",
          resource: ourMcp(),
          resources: [ourAgent(), ourScreen()],
          clientRegistrationDefaultResources: [ourAgent(), ourScreen()],
          scopes: SCOPES,
        }),
        cimd({
          metadataProfile: "mcp-2026-07-28",
          fetchClientMetadataResource: (address, { method, headers, signal } = {}) =>
            open(address instanceof Request ? address.url : address, { method, headers, signal, most: 100_000 }),
        }),
      ]
    : [];

/** What apps and the page `/allow` may call. The package has many more addresses, also for administrators. */
const calls: Record<string, string> = {
  "oauth2/authorize": "GET",
  "oauth2/consent": "POST",
  "oauth2/token": "POST",
  "oauth2/revoke": "POST",
  jwks: "GET",
};

interface Login {
  handler: (request: Request) => Promise<Response>;
  api: { getSession: (ask: { headers: Headers }) => Promise<unknown> };
}

const allow = (ask: string) =>
  new Response(null, { status: 302, headers: { Location: `/allow?${new URLSearchParams({ ask })}` } });

/** Answers an app that logs in. The page gets the request as one text, `ask`, because it is signed as it is. */
export async function answerLogin(request: Request, getAuth: () => Promise<Login>) {
  const url = new URL(request.url);
  const call = url.pathname.replace("/api/auth/", "");
  if (!appsMayAsk() || calls[call] !== request.method) return new Response(null, { status: 404 });
  const auth = await getAuth();
  if (call !== "oauth2/authorize") return auth.handler(request);
  // First the person, then the app: a stranger can't make us open addresses or fill the database.
  if (!(await auth.api.getSession({ headers: request.headers }))) return allow(url.search.slice(1));
  const answer = await auth.handler(request);
  const to = answer.headers.get("Location");
  return to?.startsWith("/allow?") ? allow(to.slice("/allow?".length)) : answer;
}

/** Where an app finds out how to log in. The package knows one address, the others are ours. */
const about = "/.well-known/oauth-protected-resource";
const known = /^\/\.well-known\/(oauth-protected-resource|oauth-authorization-server|openid-configuration)(\/|$)/;

export async function answerKnown(request: Request, getAuth: () => Promise<Login>) {
  const { pathname } = new URL(request.url);
  const other = [ourAgent(), ourScreen()].find((one) => pathname === about + new URL(one).pathname);
  if (appsMayAsk() && other)
    return Response.json({
      resource: other,
      authorization_servers: [`${env().SITE_URL}/api/auth`],
      bearer_methods_supported: ["header"],
      scopes_supported: [ACCESS],
    });
  const there = appsMayAsk() && known.test(pathname);
  return there ? (await getAuth()).handler(request) : new Response(null, { status: 404 });
}
