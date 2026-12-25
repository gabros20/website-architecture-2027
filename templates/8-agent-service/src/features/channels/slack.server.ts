// Slack, for messages that a person writes to the bot alone. Vercel's Chat SDK has the parts that know Slack: they check
// the signature, read what comes in and send what goes out. Its `Chat` isn't used: it remembers a message before anybody
// has handled it, so one that arrives while the database is away is lost.
import {
  assertSlackOk,
  callSlackApi,
  postSlackMessage,
  SlackApiError,
  updateSlackMessage,
  uploadSlackFiles,
} from "@chat-adapter/slack/api";
import { slackMrkdwnToMarkdown } from "@chat-adapter/slack/format";
import { parseSlackWebhookBody, verifySlackRequest } from "@chat-adapter/slack/webhook";
import { openRound, type Parts, type Post } from "./channel.server.ts";
import { toSlack } from "./format.ts";
import { decide, hear, isTooLong, ownerOf, shortened, type Desk } from "./inbox.server.ts";
import type { Sent } from "./outbox.server.ts";

interface Settings {
  token: string;
  /** Slack signs with it whatever it sends. */
  signing: string;
  /** Where the Web API is, with a slash at the end. */
  api: string;
  /** The people who may write, by their ids, such as U012AB3CD. */
  allow: string[];
  agent: string;
  /** For all of them together, in a day. */
  dollars: number;
  /** Whether this process works, or only answers. */
  works: boolean;
}

/** With an end, so that nothing is sent for longer than it is held. */
async function ask(to: RequestInfo | URL, init?: RequestInit) {
  const response = await fetch(to, { ...init, redirect: "error", signal: AbortSignal.timeout(12_000) });
  if (response.status === 429) throw new Later(Number(response.headers.get("retry-after")) || 30);
  return response;
}
const asFetch = Object.assign(ask, { preconnect: fetch.preconnect });

export const SLACK = "slack";
export const SLACK_PATH = "/channels/slack";

/** Another try changes nothing about these. With a wrong key or a missing right somebody can, so that waits. */
const NEVER = new Set([
  "account_inactive",
  "cannot_dm_bot",
  "channel_not_found",
  "invalid_arguments",
  "invalid_blocks",
  "msg_blocks_too_long",
  "is_archived",
  "messages_tab_disabled",
  "msg_too_long",
  "no_text",
  "restricted_action",
  "user_disabled",
  "user_not_found",
]);

class Later extends Error {
  constructor(readonly seconds: number) {
    super("Slack asks us to wait");
  }
}

/** Plain text, exactly as it is: in a formatted one a question could look like another one. */
const exact = (text: string) =>
  (text.match(/[^]{1,1500}/gu) ?? []).map((part) => ({
    type: "section",
    text: { type: "plain_text", text: part, emoji: false },
  }));

/** The bot. `answer` takes what Slack sends to SLACK_PATH, and `stop` lets what is going out finish. */
export async function openSlack(settings: Settings, { db: getDb, agents, poke }: Parts) {
  const found = agents.get(settings.agent);
  if (!found) throw new Error(`SLACK_AGENT: there is no agent "${settings.agent}"`);
  const agent = found;
  const allow = new Set(settings.allow);
  const slack = { token: settings.token, apiUrl: settings.api, fetch: asFetch };
  const quiet = { unfurlLinks: false, unfurlMedia: false };

  async function send(post: Post): Promise<Sent> {
    try {
      await write(post);
      return "done";
    } catch (error) {
      if (error instanceof Later) return { again: error.seconds };
      const code = error instanceof SlackApiError ? String(error.response?.error ?? error.status) : "no answer";
      if (code === "ratelimited") return { again: 30 };
      console.error(`Slack, post ${post.n}: ${code}`);
      return NEVER.has(code) ? "failed" : { again: 2 ** Math.min(post.tries, 10) };
    }
  }

  /** The conversation with each person. */
  const rooms = new Map<string, string>();
  async function roomOf(person: string) {
    const known = rooms.get(person);
    if (known) return known;
    const method = "conversations.open";
    const response = await callSlackApi<{ ok: boolean; channel?: { id: string } }>(method, { users: person }, slack);
    assertSlackOk(method, response);
    const { id } = response.channel!;
    rooms.set(person, id);
    return id;
  }

  async function write({ owner, kind, text, n }: Post) {
    const channel = await roomOf(owner.slice(ownerOf(SLACK, "").length));
    const post = (blocks: unknown[], shown: string) =>
      postSlackMessage({ ...slack, ...quiet, channel, blocks, text: shown });
    if (kind === "file") {
      await uploadSlackFiles([{ filename: "answer.md", data: new TextEncoder().encode(text) }], {
        ...slack,
        channelId: channel,
        initialComment: "The answer is long, so here it is as a file.",
      });
      return;
    }
    if (kind === "text") {
      try {
        await post([{ type: "markdown", text: toSlack(text) }], "An answer");
      } catch (error) {
        // It didn't like our blocks. The words matter more.
        if (!(error instanceof SlackApiError && String(error.response?.error).includes("blocks"))) throw error;
        await post(exact(text), "An answer");
      }
      return;
    }
    // Only what can be read in full can be agreed to.
    const long = isTooLong(text);
    const note = long ? "\n\nThis is too long to show here, so you can only say no." : "";
    const button = (id: string, words: string) => ({
      type: "button",
      action_id: id,
      value: String(n),
      text: { type: "plain_text", text: words },
    });
    const elements = [...(long ? [] : [button("yes", "Yes")]), button("no", "No")];
    const blocks = [...exact(shortened(text) + note), { type: "actions", elements }];
    await post(blocks, "A question waits for your yes or no.");
  }

  const round = await openRound(SLACK, { dollars: settings.dollars, works: settings.works, send }, getDb);

  /** Words that go back at once. When they get lost, nothing else does. */
  const tell = (channel: string, text: string) =>
    void postSlackMessage({ ...slack, ...quiet, channel, blocks: exact(text), text: "Answer" }).catch(() =>
      console.error("Slack didn't take an answer"),
    );

  /** False when Slack should bring it again. */
  async function take(given: ReturnType<typeof parseSlackWebhookBody>): Promise<boolean> {
    const db = await getDb();
    const bot = "teamId" in given ? (given.teamId ?? "") : "";
    const desk: Desk = { channel: SLACK, bot, sign: "!", allow, agent, poke };
    if (given.kind === "direct_message") {
      const { userId: person, channelId, subtype, botId, ts, text } = given;
      // Ours come back too, and a change or a deletion is a message as well.
      if (!person || botId || (subtype && !["file_share", "thread_broadcast"].includes(subtype))) return true;
      if (!allow.has(person)) {
        tell(channelId, `This bot doesn't know you. Your id is ${person}. Whoever runs it can add it to SLACK_ALLOW.`);
        return true;
      }
      const words = slackMrkdwnToMarkdown(text);
      const { say, isBusy } = await hear(db, desk, { id: `${channelId}/${ts}`, person, text: words });
      if (isBusy) return false;
      if (say) tell(channelId, say);
    }
    if (given.kind === "block_actions") {
      const { actions, userId: person, channelId, messageTs } = given;
      const [press] = actions;
      if (!press || !["yes", "no"].includes(press.actionId)) return true;
      const yes = press.actionId === "yes";
      const { say, text } = await decide(db, desk, { n: Number(press.value), person, yes });
      if (!channelId || !allow.has(person)) return true;
      if (!text || !messageTs) {
        tell(channelId, say);
        return true;
      }
      void updateSlackMessage({ ...slack, channel: channelId, ts: messageTs, blocks: exact(text), text: say }).catch(
        () => console.error("Slack didn't change a question that is decided"),
      );
    }
    return true;
  }

  return {
    path: SLACK_PATH,
    async answer(request: Request): Promise<Response> {
      const contentType = request.headers.get("content-type");
      const headers = request.headers;
      let body: string;
      try {
        body = await verifySlackRequest(request, { signingSecret: settings.signing });
      } catch {
        return new Response(null, { status: 401 });
      }
      try {
        const given = parseSlackWebhookBody(body, { contentType, headers });
        if (given.kind === "url_verification") return Response.json({ challenge: given.challenge });
        return new Response(null, { status: (await take(given)) ? 200 : 503 });
      } catch (error) {
        console.error(error);
        // It sends the same one again, three times within some minutes.
        return new Response(null, { status: 503 });
      }
    },
    look: round.look,
    stop: () => round.stop(),
  };
}
