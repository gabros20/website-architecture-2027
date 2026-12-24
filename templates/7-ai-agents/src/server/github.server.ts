import { createHash, createPrivateKey, sign } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { env } from "./env.server.ts";
import { Refused } from "./outside.server.ts";

export const hasGithub = () => !!env().GITHUB_APP;

const web = () => env().GITHUB_URL?.replace(/\/$/, "") ?? "https://github.com";
const apiUrl = () => (env().GITHUB_URL ? `${web()}/api/v3` : "https://api.github.com");
/** Megabytes a project may have, unpacked. */
const LARGEST = 90;

export class GithubError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call(auth: string, method: string, path: string, body?: unknown) {
  const response = await fetch(`${apiUrl()}${path}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: auth,
      "User-Agent": env().GITHUB_APP!,
      // Servers of your own often know only the older one.
      "X-GitHub-Api-Version": env().GITHUB_URL ? "2022-11-28" : "2026-03-10",
    },
    signal: AbortSignal.timeout(60_000),
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const said = (await response.json().catch(() => ({}))) as { message?: string };
    throw new GithubError(response.status, `GitHub: ${method} ${path}: ${response.status} ${said.message ?? ""}`);
  }
  return response;
}
const json = async <T>(...args: Parameters<typeof call>) => (await (await call(...args)).json()) as T;

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Proves for five minutes that we are the app. */
function appAuth() {
  const { GITHUB_APP_ID, GITHUB_APP_KEY } = env();
  const now = Math.floor(Date.now() / 1000);
  const text = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iss: GITHUB_APP_ID, iat: now - 60, exp: now + 300 })}`;
  // In the settings of most hosts a key is one line.
  const key = createPrivateKey(GITHUB_APP_KEY!.replaceAll("\\n", "\n"));
  return `Bearer ${text}.${sign("sha256", Buffer.from(text), key).toString("base64url")}`;
}

/** Where a person signs in at GitHub, and where they choose the projects the app may touch. */
export const signInUrl = (state: string, verifier: string) =>
  `${web()}/login/oauth/authorize?${new URLSearchParams({
    client_id: env().GITHUB_APP_ID!,
    redirect_uri: `${env().SITE_URL}/api/github`,
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  })}`;
export const installUrl = (state: string) =>
  `${web()}/apps/${env().GITHUB_APP}/installations/new?${new URLSearchParams({ state })}`;

export interface Found {
  installation: number;
  githubId: number;
  name: string;
}

/**
 * The projects that this person may write to and that the app was allowed into. GitHub says so for the person itself:
 * the number of an installation in an address proves nothing. Their token is used here and given back.
 */
export async function projectsOf(code: string, verifier?: string): Promise<Found[]> {
  const { GITHUB_APP_ID: id, GITHUB_APP_SECRET: secret } = env();
  const response = await fetch(`${web()}/login/oauth/access_token`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: id, client_secret: secret, code, code_verifier: verifier }),
    signal: AbortSignal.timeout(30_000),
  });
  const { access_token: token } = (await response.json()) as { access_token?: string };
  if (!token) throw new GithubError(401, "GitHub took the code for no login");
  const auth = `Bearer ${token}`;
  try {
    const { installations } = await json<{ installations: { id: number }[] }>(
      auth,
      "GET",
      "/user/installations?per_page=100",
    );
    const all = await Promise.all(
      installations.map(async ({ id: installation }) => {
        const found: Found[] = [];
        for (let page = 1; page <= 5; page++) {
          const { repositories } = await json<{
            repositories: { id: number; full_name: string; permissions?: { push?: boolean } }[];
          }>(auth, "GET", `/user/installations/${installation}/repositories?per_page=100&page=${page}`);
          for (const { id: githubId, full_name: name, permissions } of repositories)
            if (permissions?.push) found.push({ installation, githubId, name });
          if (repositories.length < 100) break;
        }
        return found;
      }),
    );
    return all.flat();
  } finally {
    const basic = `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
    await call(basic, "DELETE", `/applications/${id}/token`, { access_token: token }).catch(console.error);
  }
}

export interface Change {
  path: string;
  mode: "100644" | "100755";
  /** In base64. Nothing for a file that is gone. */
  content: string | null;
}

export interface Pull {
  branch: string;
  /** The commit it starts from. */
  base: string;
  changes: Change[];
  title: string;
  body: string;
}

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
/** Nothing when it isn't text. */
function textIn(base64: string) {
  try {
    const text = utf8.decode(Buffer.from(base64, "base64"));
    return text.includes("\0") ? undefined : text;
  } catch {
    return undefined;
  }
}

/** One project, with a key that opens only this one and only for an hour. */
export async function openProject({ installation, githubId, name }: Found) {
  const { token } = await json<{ token: string }>(
    appAuth(),
    "POST",
    `/app/installations/${installation}/access_tokens`,
    {
      repository_ids: [githubId],
      permissions: { contents: "write", pull_requests: "write" },
    },
  );
  const auth = `Bearer ${token}`;
  const at = `/repos/${name}`;
  const branch = async () => (await json<{ default_branch: string }>(auth, "GET", at)).default_branch;
  return {
    /** The latest commit of the main branch. */
    head: async () =>
      (await json<{ sha: string }>(auth, "GET", `${at}/commits/${encodeURIComponent(await branch())}`)).sha,
    /** All files of a commit as a tar archive. */
    async files(sha: string) {
      const packed = await (await call(auth, "GET", `${at}/tarball/${sha}`)).bytes();
      try {
        return gunzipSync(packed, { maxOutputLength: LARGEST * 1024 ** 2 });
      } catch {
        throw new Refused(`The project is larger than ${LARGEST} MB`);
      }
    },
    /**
     * Puts the changes on a branch of their own and opens a pull request. The same branch again replaces what was on
     * it, so after a crash there is still one.
     */
    async open({ branch: name_, base, changes, title, body }: Pull) {
      const { tree: before } = await json<{ tree: { sha: string } }>(auth, "GET", `${at}/git/commits/${base}`);
      const tree = [];
      for (const { path, mode, content } of changes) {
        const file = { path, mode, type: "blob" };
        const text = content === null ? undefined : textIn(content);
        // Texts go along in one request. GitHub slows down whoever sends hundreds.
        if (text !== undefined) tree.push({ ...file, content: text });
        else if (content === null) tree.push({ ...file, sha: null });
        else {
          const blob = { content, encoding: "base64" };
          tree.push({ ...file, sha: (await json<{ sha: string }>(auth, "POST", `${at}/git/blobs`, blob)).sha });
        }
      }
      const { sha: after } = await json<{ sha: string }>(auth, "POST", `${at}/git/trees`, {
        base_tree: before.sha,
        tree,
      });
      const { sha } = await json<{ sha: string }>(auth, "POST", `${at}/git/commits`, {
        message: title,
        tree: after,
        parents: [base],
      });
      await call(auth, "POST", `${at}/git/refs`, { ref: `refs/heads/${name_}`, sha }).catch(async (error: unknown) => {
        if (!(error instanceof GithubError && error.status === 422)) throw error;
        await call(auth, "PATCH", `${at}/git/refs/heads/${name_}`, { sha, force: true });
      });
      const head = `${name.split("/")[0]}:${name_}`;
      type Known = { number: number; html_url: string };
      const [known] = await json<Known[]>(auth, "GET", `${at}/pulls?${new URLSearchParams({ head, state: "all" })}`);
      const pull = known
        ? await json<Known>(auth, "PATCH", `${at}/pulls/${known.number}`, { title, body })
        : await json<Known>(auth, "POST", `${at}/pulls`, { title, body, head: name_, base: await branch() });
      return { number: pull.number, url: pull.html_url };
    },
  };
}
export type Project = Awaited<ReturnType<typeof openProject>>;
