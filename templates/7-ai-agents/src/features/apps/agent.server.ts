import { createHash } from "node:crypto";
import { AgentCard, Role, TaskState, type Artifact, type Message, type StreamResponse, type Task } from "@a2a-js/sdk";
import {
  A2AError,
  ContentTypeNotSupportedError,
  ExtendedAgentCardNotConfiguredError,
  PushNotificationNotSupportedError,
  RequestMalformedError,
  TaskNotCancelableError,
  TaskNotFoundError,
  UnsupportedOperationError,
} from "@a2a-js/sdk/errors";
import {
  JsonRpcTransportHandler,
  ServerCallContext,
  validateVersion,
  type A2ARequestHandler,
} from "@a2a-js/sdk/server";
import { brand } from "../../lib/brand.ts";
import { sendEvents } from "../../lib/sse.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { addPart, type Part, type Status } from "../chat/part.ts";
import { follow } from "../chat/store.server.ts";
import { stop } from "../runs/store.server.ts";
import { answerOf, askFor, pageOf, textOf, WAIT, type Start } from "./ask.server.ts";
import { ACCESS, ourAgent } from "./login.server.ts";

// The assistant as an agent that other agents can ask, over A2A. A task there is a run here, a context a conversation.

/** What our agent says about itself to everybody. */
export function agentCard(): AgentCard {
  const login = `${env().SITE_URL}/api/auth/oauth2`;
  return {
    name: brand,
    description: "The assistant of one person. It knows their files and memory, and works on longer tasks.",
    version: "1.0.0",
    provider: undefined,
    supportedInterfaces: [{ url: ourAgent(), protocolBinding: "JSONRPC", protocolVersion: "1.0", tenant: "" }],
    capabilities: { streaming: true, pushNotifications: false, extendedAgentCard: false, extensions: [] },
    securitySchemes: {
      login: {
        scheme: {
          $case: "oauth2SecurityScheme",
          value: {
            description: "The person lets your agent in. Its client id is the address of its metadata document.",
            oauth2MetadataUrl: `${env().SITE_URL}/.well-known/oauth-authorization-server/api/auth`,
            flows: {
              flow: {
                $case: "authorizationCode",
                value: {
                  authorizationUrl: `${login}/authorize`,
                  tokenUrl: `${login}/token`,
                  refreshUrl: `${login}/token`,
                  scopes: { [ACCESS]: "Asking the assistant" },
                  pkceRequired: true,
                },
              },
            },
          },
        },
      },
    },
    securityRequirements: [{ schemes: { login: { list: [ACCESS] } } }],
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["text/markdown"],
    skills: [
      {
        id: "ask",
        name: "Ask the assistant",
        description: "Answers questions about the person's files and works on tasks for them.",
        tags: ["assistant"],
        examples: ["When does the contract with the printer end?"],
        inputModes: [],
        outputModes: [],
        securityRequirements: [],
      },
    ],
    signatures: [],
  };
}

const states: Record<Status, TaskState> = {
  working: TaskState.TASK_STATE_WORKING,
  away: TaskState.TASK_STATE_WORKING,
  waiting: TaskState.TASK_STATE_INPUT_REQUIRED,
  done: TaskState.TASK_STATE_COMPLETED,
  stopped: TaskState.TASK_STATE_CANCELED,
  modelDown: TaskState.TASK_STATE_FAILED,
  limit: TaskState.TASK_STATE_FAILED,
  interrupted: TaskState.TASK_STATE_FAILED,
};
const reasons: Partial<Record<Status, string>> = {
  waiting: "The person has to say yes or no first, and only they can, here:",
  modelDown: "The model didn't answer. Try again later.",
  limit: "The person has used up their limit. This page says when it goes on:",
  interrupted: "It broke off. Send it again as a new message.",
};

const text = (value: string, mediaType = "text/plain") => ({
  content: { $case: "text" as const, value },
  metadata: undefined,
  filename: "",
  mediaType,
});
const artifact = (value: string): Artifact => ({
  artifactId: "answer",
  name: "Answer",
  description: "",
  parts: [text(value, "text/markdown")],
  metadata: undefined,
  extensions: [],
});
function statusOf(status: Status, id: string, threadId: string) {
  const reason = reasons[status];
  const about = status === "waiting" || status === "limit" ? `${reason} ${pageOf(threadId)}` : reason;
  const message: Message | undefined = about
    ? {
        messageId: `${id}-${status}`,
        contextId: threadId,
        taskId: id,
        role: Role.ROLE_AGENT,
        parts: [text(about)],
        metadata: undefined,
        extensions: [],
        referenceTaskIds: [],
      }
    : undefined;
  return { state: states[status], message, timestamp: new Date().toISOString() };
}
const taskOf = (id: string, { status, threadId, text: answer }: Awaited<ReturnType<typeof answerOf>>): Task => ({
  id,
  contextId: threadId,
  status: statusOf(status, id, threadId),
  artifacts: answer ? [artifact(answer)] : [],
  history: [],
  metadata: undefined,
});

const isId = (id: string) => z.uuid().safeParse(id).success;
/** The other agent names its message. The same message again, after a lost connection, has to become the same run. */
function runOf(userId: string, app: string, message: string) {
  const hash = createHash("sha256")
    .update(JSON.stringify([userId, app, message]))
    .digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/** The library sends the words of every error out. So only those that are meant for the other side stay, and the rest
 * goes to our log. */
function known(error: unknown) {
  if (error instanceof A2AError) return error;
  if (error instanceof Refused) return new RequestMalformedError(error.message);
  // The other side hung up while we waited.
  if (!(error instanceof DOMException && error.name === "AbortError")) console.error(error);
  return new Error("Something went wrong here");
}
const quiet = <T>(work: Promise<T>) =>
  work.catch((error: unknown) => {
    throw known(error);
  });

const no = (Wrong: new () => Error) => () => Promise.reject(new Wrong());

/** The assistant of one person, for one app. */
function agentOf(db: Db, userId: string, app: string, signal: AbortSignal, start: Start): A2ARequestHandler {
  const read = async (id: string, seconds: number) => {
    if (!isId(id)) throw new TaskNotFoundError();
    try {
      return taskOf(id, await answerOf(db, userId, id, signal, seconds));
    } catch (error) {
      throw error instanceof Refused ? new TaskNotFoundError() : error;
    }
  };
  /** Writes the question down and gives the id of its run. */
  const take = async (message: Message | undefined) => {
    if (!message?.messageId || !message.parts.length) throw new RequestMalformedError("A message with an id and text");
    const said = message.parts.map(({ content }) => {
      if (content?.$case !== "text") throw new ContentTypeNotSupportedError("Only text");
      return content.value;
    });
    const question = said.join("\n\n").trim();
    if (!question || question.length > 50_000) throw new RequestMalformedError("Between 1 and 50,000 characters");
    // A task here is one answer. What comes next is a new one in the same context, and a yes comes from the person.
    if (message.taskId) throw new UnsupportedOperationError("Send it without taskId, with the same contextId");
    if (message.contextId && !isId(message.contextId)) throw new RequestMalformedError("There is no such contextId");
    const id = runOf(userId, app, message.messageId);
    await askFor(db, userId, id, message.contextId || id, question, start);
    return id;
  };
  const cancel = async (id: string) => {
    const { status } = await read(id, 0);
    if (![states.working, states.waiting].includes(status!.state)) throw new TaskNotCancelableError();
    await stop(db, userId, id);
    return read(id, 5);
  };
  async function* watch(id: string): AsyncGenerator<StreamResponse, void, undefined> {
    const task = await read(id, 0);
    const { contextId } = task;
    yield { payload: { $case: "task", value: { ...task, artifacts: [] } } };
    const parts: Part[] = [];
    let sent = "";
    for await (const part of follow(db, userId, id)) {
      addPart(parts, part);
      const now = textOf(parts);
      // Another server may have begun again: then the whole text replaces what was sent.
      const append = !!sent && now.startsWith(sent);
      if (now !== sent) {
        const value = {
          taskId: id,
          contextId,
          artifact: artifact(append ? now.slice(sent.length) : now),
          append,
          lastChunk: false,
          metadata: undefined,
        };
        yield { payload: { $case: "artifactUpdate", value } };
        sent = now;
      }
      if (part.type === "end") {
        const status = statusOf(part.status, id, contextId);
        yield { payload: { $case: "statusUpdate", value: { taskId: id, contextId, status, metadata: undefined } } };
      }
    }
  }
  return {
    getAgentCard: () => Promise.resolve(agentCard()),
    getAuthenticatedExtendedAgentCard: no(ExtendedAgentCardNotConfiguredError),
    sendMessage: ({ message, configuration }) =>
      quiet(take(message).then((id) => read(id, configuration?.returnImmediately ? 0 : WAIT))),
    async *sendMessageStream({ message }) {
      yield* watch(await take(message));
    },
    getTask: ({ id }) => quiet(read(id, 0)),
    async *resubscribe({ id }) {
      yield* watch(id);
    },
    cancelTask: ({ id }) => quiet(cancel(id)),
    // An app would see what others asked too: we don't keep which app a question came from.
    listTasks: no(UnsupportedOperationError),
    createTaskPushNotificationConfig: no(PushNotificationNotSupportedError),
    getTaskPushNotificationConfig: no(PushNotificationNotSupportedError),
    listTaskPushNotificationConfigs: no(PushNotificationNotSupportedError),
    deleteTaskPushNotificationConfig: no(PushNotificationNotSupportedError),
  };
}

export async function answerAgent(db: Db, userId: string, app: string, request: Request, start: Start) {
  const body = (await request.json().catch(() => null)) as { id?: string | number | null } | null;
  const failed = (error: unknown) =>
    Response.json({
      jsonrpc: "2.0",
      id: body?.id ?? null,
      error: JsonRpcTransportHandler.mapToJSONRPCError(known(error)),
    });
  try {
    const context = new ServerCallContext({ requestedVersion: request.headers.get("A2A-Version") ?? "" });
    validateVersion(context.requestedVersion, agentCard(), "JSONRPC");
    const agent = agentOf(db, userId, app, request.signal, start);
    const answer = await new JsonRpcTransportHandler(agent).handle(body ?? "", context);
    if (!(Symbol.asyncIterator in answer)) return Response.json(answer);
    // The first event shows whether there is a task at all.
    const first = await answer.next();
    return sendEvents(
      (async function* events() {
        if (!first.done) yield first.value;
        yield* answer;
      })(),
    );
  } catch (error) {
    return failed(error);
  }
}
