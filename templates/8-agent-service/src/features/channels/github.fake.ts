// Only for tests: GitHub is `emulate` from Vercel Labs. It knows apps with their signed badges, keys with rights, issues
// and comments. In front of it stands what it doesn't have: the one question in GraphQL, reactions, and "nothing is new".
import { createEmulator } from "emulate";

export const SHOP = "acme/shop";
export const APP = "123";

interface Row {
  id: number;
  node_id: string;
  number: number;
  title: string;
  body: string;
  user: { login: string; id: number };
  issue_url?: string;
  updated_at: string;
}

/** As GraphQL has it: a bot without the end of its name and without a number. */
const author = ({ login, id }: Row["user"]) =>
  login.endsWith("[bot]") ? { login: login.slice(0, -5) } : { login, databaseId: id };

export async function fakeGithub() {
  const emulator = await createEmulator({
    service: "github",
    port: 20_000 + Math.floor(Math.random() * 20_000),
    seed: {
      tokens: Object.fromEntries(["ada", "ben", "eve"].map((login) => [login, { login, scopes: ["repo"] }])),
      github: {
        users: ["ada", "ben", "eve"].map((login) => ({ login })),
        orgs: [{ login: "acme", members: ["ada", "ben", "eve"].map((login) => ({ login, role: "admin" })) }],
        repos: [
          { owner: "acme", name: "shop", private: true },
          { owner: "acme", name: "open", private: false },
        ],
        apps: [
          {
            app_id: Number(APP),
            slug: "agents",
            name: "Agents",
            // More than the bot should ask for.
            permissions: { issues: "write", pull_requests: "write", contents: "write", metadata: "read" },
            installations: [{ installation_id: 7, account: "acme", repository_selection: "all" }],
          },
        ],
      },
    },
  });

  async function call<T>(login: string, path: string, body?: object, method = body ? "POST" : "GET"): Promise<T> {
    const response = await fetch(emulator.url + path, {
      method,
      headers: { Authorization: `Bearer ${login}`, "Content-Type": "application/json" },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
    return (await response.json()) as T;
  }
  /** The published version sends this address to the one for a single issue, so the list is put together here. */
  async function comments(token: string, since = "") {
    const issues = await call<Row[]>(token, `/repos/${SHOP}/issues?state=all&per_page=100`);
    const some = issues.map((one) => call<Row[]>(token, `/repos/${SHOP}/issues/${one.number}/comments?per_page=100`));
    const all = (await Promise.all(some)).flat().filter((one) => one.updated_at >= since);
    return { issues, all: all.toSorted((a, b) => a.id - b.id) };
  }
  async function about(node: string) {
    const { issues, all } = await comments("ada");
    const editor = fake.editors.get(node);
    const full = (issue: Row) => ({
      number: issue.number,
      title: issue.title,
      body: issue.body,
      author: author(issue.user),
      comments: {
        nodes: all
          .filter((one) => one.issue_url!.endsWith(`/${issue.number}`))
          .map(({ node_id: id, body, user }) => ({ id, body, author: author(user) })),
      },
    });
    const changed = { editor: editor ? { login: editor } : null };
    const issue = issues.find((one) => one.node_id === node);
    if (issue) return { ...changed, ...full(issue) };
    const comment = all.find((one) => one.node_id === node);
    if (!comment) return null;
    return { ...changed, issue: full(issues.find((one) => comment.issue_url!.endsWith(`/${one.number}`))!) };
  }

  const fake = {
    url: "",
    key: emulator.generatedSecrets.find(({ kind }) => kind === "github.app_private_key")!.value,
    /** Who changed something last, by its `node_id`. */
    editors: new Map<string, string>(),
    /** What the next comments of the bot get instead of a yes. "lost": it takes them, and nobody hears so. */
    answers: [] as (Response | "lost")[],
    /** What was asked for, with the status of the answer. */
    asked: [] as string[],
    nods: [] as { path: string; content: string }[],
    call,
    say: (login: string, issue: number, body: string) =>
      call<Row>(login, `/repos/${SHOP}/issues/${issue}/comments`, { body }),
    open: (login: string, title: string, body = "") => call<Row>(login, `/repos/${SHOP}/issues`, { title, body }),
    async bot(issue: number) {
      const all = await call<Row[]>("ada", `/repos/${SHOP}/issues/${issue}/comments?per_page=100`);
      return all.filter(({ user }) => user.login === "agents[bot]").map(({ body }) => body);
    },
    ids: {} as Record<string, number>,
    /** Everything new: no issues, no comments. */
    reset() {
      emulator.reset();
      fake.editors.clear();
      [fake.answers, fake.asked, fake.nods] = [[], [], []];
    },
    async stop() {
      await server.stop(true);
      await emulator.close();
    },
  };

  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const { pathname, search, searchParams } = new URL(request.url);
      const answer = async () => {
        if (pathname === "/graphql") {
          const { variables } = (await request.json()) as { variables: { id: string } };
          return Response.json({ data: { node: await about(variables.id) } });
        }
        if (pathname.endsWith("/reactions")) {
          const { content } = (await request.json()) as { content: string };
          fake.nods.push({ path: pathname, content });
          return Response.json({}, { status: 201 });
        }
        const [, person] = /^\/user\/(\d+)$/.exec(pathname) ?? [];
        if (person) {
          const [login] = Object.entries(fake.ids).find(([, id]) => id === Number(person)) ?? [];
          return Response.json({ login, id: Number(person), type: "User" });
        }
        const isComment = request.method === "POST" && pathname.endsWith("/comments");
        const other = isComment ? fake.answers.shift() : undefined;
        if (other instanceof Response) return other;
        const isList = pathname === `/repos/${SHOP}/issues/comments`;
        const response = isList
          ? Response.json(
              (await comments(request.headers.get("authorization")!.slice(7), searchParams.get("since")!)).all,
            )
          : await fetch(emulator.url + pathname + search, {
              method: request.method,
              headers: request.headers,
              ...(request.method === "POST" && { body: await request.text() }),
            });
        if (other === "lost") return new Response("Bad Gateway", { status: 502 });
        const text = await response.text();
        const etag = `W/"${Bun.hash(text)}"`;
        if (request.method === "GET" && request.headers.get("if-none-match") === etag)
          return new Response(null, { status: 304 });
        return new Response(text, { status: response.status, headers: { etag, "content-type": "application/json" } });
      };
      const response = await answer();
      fake.asked.push(`${request.method} ${pathname} ${response.status}`);
      return response;
    },
  });
  fake.url = server.url.href.replace(/\/$/, "");
  for (const login of ["ada", "ben", "eve"]) fake.ids[login] = (await call<{ id: number }>(login, "/user")).id;
  return fake;
}
