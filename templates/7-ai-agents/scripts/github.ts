// A GitHub that lives in memory, for the tests and `bun run preview`: one app, one person, two projects. It checks what
// the real one checks: the signature of the app, which project a key opens, the proof of a login. It says yes by itself.
import { createHash, createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { gzipSync } from "node:zlib";
import { tarOf } from "../src/server/tar.server.ts";

const NAMES = ["ada/ink", "ada/secrets"];

interface Tree {
  [path: string]: { mode: string; content: Buffer };
}
interface Commit {
  tree: Tree;
  parent?: string;
  message: string;
}
export interface Pull {
  number: number;
  title: string;
  body: string;
  head: string;
  base: string;
  html_url: string;
}

const no = (status: number, message = "No") => Response.json({ message }, { status });
const token = () => crypto.randomUUID();
const id = () => createHash("sha1").update(token()).digest("hex");

const keep = <T>(map: Map<string, T>, value: T) => {
  const sha = id();
  map.set(sha, value);
  return sha;
};

export function github(files: Record<string, string>, { port = 0, back = "" } = {}) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const settings = {
    GITHUB_APP: "ink-assistant",
    GITHUB_APP_ID: "client",
    GITHUB_APP_SECRET: "only-for-tests",
    // As most hosts want it: one line.
    GITHUB_APP_KEY: privateKey.export({ type: "pkcs1", format: "pem" }).replaceAll("\n", "\\n"),
  };
  const codes = new Map<string, string | null>();
  const people = new Set<string>();
  const keys = new Map<string, number[]>();
  const trees = new Map<string, Tree>();
  const blobs = new Map<string, Buffer>();
  const commits = new Map<string, Commit>();
  const refs = new Map<string, string>();
  const pulls: Pull[] = [];
  const seen: string[] = [];
  const first: Tree = Object.fromEntries(
    Object.entries(files).map(([path, content]) => [path, { mode: "100644", content: Buffer.from(content) }]),
  );
  refs.set("main", keep(commits, { tree: first, message: "First" }));

  /** Whether the app signed this itself, not long ago. */
  function isApp(jwt: string) {
    const [head = "", body = "", signature = ""] = jwt.split(".");
    const { iss, exp, iat } = JSON.parse(Buffer.from(body, "base64url").toString()) as Record<string, number | string>;
    const now = Date.now() / 1000;
    const fresh = Number(exp) > now && Number(exp) - now < 600 && Number(iat) <= now;
    const key = createPublicKey(publicKey.export({ type: "spki", format: "pem" }));
    const signed = verify("sha256", Buffer.from(`${head}.${body}`), key, Buffer.from(signature, "base64url"));
    return signed && fresh && iss === settings.GITHUB_APP_ID;
  }

  function inProject(method: string, path: string, query: URLSearchParams, body: Record<string, unknown>): Response {
    if (path === "") return Response.json({ default_branch: "main" });
    if (path === "/commits/main") return Response.json({ sha: refs.get("main") });
    const [, kind, what = "", more = ""] = path.split("/");
    if (kind === "tarball") {
      const { tree } = commits.get(what)!;
      const entries = Object.entries(tree).map(([file, { mode, content }]) => ({
        path: `ada-ink-${what.slice(0, 7)}/${file}`,
        content,
        mode: Number.parseInt(mode.slice(3), 8),
      }));
      return new Response(gzipSync(tarOf(entries)));
    }
    if (path.startsWith("/git/commits/")) return Response.json({ tree: { sha: more } });
    if (path === "/git/blobs") return Response.json({ sha: keep(blobs, Buffer.from(String(body.content), "base64")) });
    if (path === "/git/trees") {
      // The tree of a commit has the number of the commit here.
      const tree: Tree = { ...commits.get(String(body.base_tree))!.tree };
      for (const { path: file, mode, sha, content } of body.tree as Record<string, string | null>[])
        if (sha === null) delete tree[file!];
        else tree[file!] = { mode: mode!, content: sha ? blobs.get(sha)! : Buffer.from(content!) };
      return Response.json({ sha: keep(trees, tree) });
    }
    if (path === "/git/commits") {
      const commit = {
        tree: trees.get(String(body.tree))!,
        parent: (body.parents as string[])[0]!,
        message: String(body.message),
      };
      return Response.json({ sha: keep(commits, commit) });
    }
    if (path === "/git/refs") {
      const branch = String(body.ref).replace("refs/heads/", "");
      if (refs.has(branch)) return no(422, "Reference already exists");
      refs.set(branch, String(body.sha));
      return Response.json({}, { status: 201 });
    }
    if (path.startsWith("/git/refs/heads/")) {
      refs.set(path.replace("/git/refs/heads/", ""), String(body.sha));
      return Response.json({});
    }
    if (path === "/pulls" && method === "GET")
      return Response.json(pulls.filter((pull) => `ada:${pull.head}` === query.get("head")));
    if (path === "/pulls") {
      const number = pulls.length + 1;
      const pull = { ...(body as unknown as Pull), number, html_url: `${server.url.origin}/ada/ink/pull/${number}` };
      pulls.push(pull);
      return Response.json(pull, { status: 201 });
    }
    if (kind === "pulls") return Response.json(Object.assign(pulls[Number(what) - 1]!, body));
    return no(404);
  }

  const server: Bun.Server<undefined> = Bun.serve({
    port,
    async fetch(request): Promise<Response> {
      const url = new URL(request.url);
      const { method } = request;
      seen.push(`${method} ${url.pathname}`);
      const give = (challenge: string | null, to: string) => {
        const code = token();
        codes.set(code, challenge);
        return Response.redirect(`${to}?${new URLSearchParams({ code, state: url.searchParams.get("state")! })}`, 302);
      };
      if (url.pathname === "/login/oauth/authorize")
        return give(url.searchParams.get("code_challenge"), url.searchParams.get("redirect_uri")!);
      if (url.pathname === "/apps/ink-assistant/installations/new") return give(null, back);
      if (/^\/ada\/ink\/pull\/\d+$/.test(url.pathname)) return new Response("A pull request");
      const body = method === "GET" ? {} : ((await request.json()) as Record<string, unknown>);
      if (url.pathname === "/login/oauth/access_token") {
        const challenge = codes.get(String(body.code));
        const proof = createHash("sha256").update(String(body.code_verifier)).digest("base64url");
        const right = challenge === null || challenge === proof;
        codes.delete(String(body.code));
        if (challenge === undefined || !right || body.client_secret !== settings.GITHUB_APP_SECRET)
          return Response.json({ error: "bad_verification_code" });
        const made = token();
        people.add(made);
        return Response.json({ access_token: made });
      }
      const auth = request.headers.get("authorization") ?? "";
      const key = auth.replace("Bearer ", "");
      const path = url.pathname.replace("/api/v3", "");
      if (path === "/applications/client/token") {
        people.delete(String(body.access_token));
        return new Response(null, { status: 204 });
      }
      if (path === "/user/installations")
        return people.has(key) ? Response.json({ installations: [{ id: 7 }] }) : no(401);
      if (path === "/user/installations/7/repositories") {
        if (!people.has(key)) return no(401);
        // Only the first one may be changed by this person.
        const repositories = NAMES.map((name, i) => ({ id: i + 1, full_name: name, permissions: { push: i === 0 } }));
        return Response.json({ repositories });
      }
      if (path === "/app/installations/7/access_tokens") {
        if (!isApp(key)) return no(401);
        const made = token();
        keys.set(made, body.repository_ids as number[]);
        return Response.json({ token: made }, { status: 201 });
      }
      const name = NAMES.find((one) => path === `/repos/${one}` || path.startsWith(`/repos/${one}/`));
      if (!name || !keys.get(key)?.includes(NAMES.indexOf(name) + 1)) return no(404, "Not Found");
      return inProject(method, path.replace(`/repos/${name}`, ""), url.searchParams, body);
    },
  });
  return {
    settings: { ...settings, GITHUB_URL: server.url.origin },
    pulls,
    people,
    seen,
    /** The files on a branch, as text. */
    on: (branch: string) =>
      Object.fromEntries(
        Object.entries(commits.get(refs.get(branch) ?? "")?.tree ?? {}).map(([p, f]) => [p, f.content.toString()]),
      ),
    commitOn: (branch: string) => commits.get(refs.get(branch) ?? ""),
    head: () => refs.get("main")!,
    push: (path: string, content: string) => {
      const parent = refs.get("main")!;
      const tree = { ...commits.get(parent)!.tree, [path]: { mode: "100644", content: Buffer.from(content) } };
      refs.set("main", keep(commits, { tree, parent, message: "More" }));
    },
    stop: () => server.stop(true),
  };
}
