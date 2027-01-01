# Agents behind your app

Needs a running [agent service](https://github.com/gabros20/website-architecture-2027/tree/main/templates/8-agent-service), a project of its own next to this one. Your app keeps the key, says who is signed in, and passes requests on. The browser never sees the key, and nothing here waits for a model.

- **When:** people ask in their own words, or something has to go on after they closed the page. One text from one model call is [ai](../ai/README.md).
- A key for this app, made in the service: `bun run key add shop --may read,work,for --dollars 10 --agents guide`, with the agents that this app uses. The dollars are for everybody together, in a day. Leave `answer` out as long as the agent has no tool that asks first. With it, set `answers: true` below.
- **The agent only knows what its tools give it.** For the data of this app, write it a tool that calls your API ([public-api](../public-api/README.md)) with the person from `asker.userId`. It then gets what that person may see, and nothing else.
- **Whoever deletes their account takes their conversations along.** They are in the database of the service, so a job deletes them there, and tries again for three days while it is away. A visitor without an account has only a number in a cookie: for those set `KEEP_DAYS` in the service, or what they wrote stays for good.
- Every person reads only their own tasks. The service checks that, by the id that your app sends.
- `chat.js` is the window of the service, 5 KB, loaded with the first click. For a window of your own, copy `src/client.ts` of the service and start with `connect("/api/ai", "")`.

## What is in it

| | |
| --- | --- |
| Brings along | [jobs](../jobs/README.md) |
| Pages | none |
| Addresses | `/api/ai/$` |
| Settings | `AGENT_KEY`, `AGENT_URL` |
| Adds itself to | `server/jobs.ts`, `server/halts.ts`, `server/leaving.ts` |
| Tests | `src/features/agents/door.test.ts`, `src/features/agents/leaving.test.ts` |

## Where it stops

- **It needs a service that is at least as new.** The service refuses a field that it doesn't know, so update the service first, and then the door.
- There is no agent in this app. Without the service the button says that the assistant is away.
- One door leads to one agent.
- When staff suspend somebody, a job stops what the agents are doing for them, within seconds. While the service is away, it tries again.
- The agent knows nothing of this app until you give it a tool.
- For an assistant with pages, files and memory of its own start from `7-ai-agents` instead.

## Build on it

- **The button** is `<AskButton away={t.away}>{t.ask}</AskButton>` from `features/agents/AskButton.tsx`, wherever it fits. `away` is what it says while the service can't be reached.
- **A tool for your data:** an address as in [public-api](../public-api/README.md), and in the service a file in the `tools/` of the agent. Begin with one that only reads.
- **A second assistant** is a second route like `api/ai`, with another `agent` in `door.server.ts`.
- **A window of your own** uses `src/client.ts` of the service. The door stays as it is.
- **Keep:** who asks comes from the login of this app, and never from the browser. `front.ts` is the same file as in the service: change its settings in `door.server.ts` and not the file.

## In your files

```sh into=".env.example"
# The agent service behind /api/ai, and the key that it made for this app.
AGENT_URL=
AGENT_KEY=
```
