# Chats as a way in, and agents that talk to agents

25 December 2026. Read in code: Vercel's Chat SDK, eve, OpenClaw, Mastra, OpenMausBot. Documentation: the Telegram Bot API 10.5 of 22 November 2026, Slack, A2A. What we built is in `templates/8-agent-service/src/features/channels`, with tests against a server that answers like Telegram.

## What the others taught

1. **Write it down before you say that it arrived.** The Chat SDK claims the number of a message, answers 200 and works on it afterwards. A server that dies in between loses it, because Telegram won't send it again (`adapter-telegram/src/index.ts:842-899`). Words that wait in its queue are dropped after 90 seconds.
2. **Nobody sends exactly once.** OpenClaw writes down that it began to send and then leaves most of it alone, OpenMausBot may repeat an answer. We repeat it, because a doubled answer is better than none.
3. **Who somebody is comes from a number.** Names and @handles change hands.
4. **Steering is the best default** while an agent works (OpenClaw, eve). We had that already.
5. **A yes belongs to whoever was asked.** eve checks that. Mastra lets anybody in the room press unless a setting says otherwise.

## Decisions

| Question | Decision | Why |
| --- | --- | --- |
| Which one first | Telegram | One token, one number for each message, no sign-in for an app, no answer within three seconds. Slack came a day later, see [21](21-vercel-labs.md) |
| Library | None for Telegram, three small parts of the Chat SDK for Slack | See 1 above for the rest of it. Its queue, locks and tables would stand beside ours |
| Table for what comes in | Only the numbers, for three days | Telegram repeats a message until it hears yes. So the task itself is written before the yes, together with the number of the message. Without it a `/stop` that came twice stopped the next task too |
| Table for what goes out | One row for each message | Order, tries, and "not before" when Telegram is busy |
| Webhook or asking | Both, with the same code behind them | A webhook lets any number of servers answer. Asking works on a laptop, which has no address |
| Text that appears word by word | No | Telegram allows about one message a second in a chat. "Is typing" says enough |
| Its format for markdown | No | It opens the address of every picture by itself. That is a way out for private words |
| Groups | Not yet | Everybody there would read what one person's agent answers. They need an owner and a memory of their own |
| Files, pictures, voice | Not yet | The service has no place for files. `7-ai-agents` has |
| Pairing codes, links to accounts | No | A list of numbers is enough for a service that one person or team runs |

## What a second reader found

After our own tests were green, another agent got only the code and the order to break it. It came back with twelve faults in the channel and the factory, ten of them shown with a test of its own. All are repaired, and each has a test now:

| Fault | Now |
| --- | --- |
| An old question could say yes to a new call, when a model used the id of the first one again and notes had replaced it | An id stays one call for the whole conversation. That was a fault of the engine, so the other clients had it too |
| Whoever was taken off the list could still press yes | Buttons ask the list too |
| Two helpers that asked with the same id were one question, and the task waited for ever | The task that asks is part of the key |
| A `/stop` or `/new` that came twice did its work twice | See the table above |
| While the database was away for more than five seconds, waiting messages were thrown away | Only a message that fails while the database answers is left out |
| While Telegram was away for a minute, answers were given up | They wait for a day, and are tried less and less often |
| `[https://github.com/me](https://hub.com)` didn't say where it leads | Only a link whose words are its own address is shown without it |

Looking into the race of these repairs we found one more, older than the channel: words written in the second after a stop went to the answer that was just ending, and nobody replied. An answer that was told to stop takes no more words now.

A third reader got the repairs. Three servers, 36 people, buttons, stops and helpers at the same moment on a real Postgres brought nothing new, and the books agreed to the cent. Two things did: a database that only reads for a while (a standby that isn't ready) counted as well and cost messages, and with 200 open questions a new answer never got its turn.

## Agents that talk to agents

Inside one service there is nothing to add. An agent asks others by name (`ask_agent`), waits without holding a server, pays from its own budget, and a ring of agents stops the start. Free messages between agents bring loops: OpenClaw needed a guard for bots that answer each other, and a depth limit. In our teams a program stands between them, and none of them can step on another's work, because each has a conversation and a sandbox of its own.

**With an agent of somebody else** it would be a member of a team with an address and a key from the settings, called with a task whose id comes from the call. What has to be decided then: it gets no team of its own from us, its answer counts as the words of a stranger, its costs are booked on whoever asked, and there is an end to waiting. `7-ai-agents` speaks A2A towards the outside already. For the service it comes when somebody has a real second agent.

## Which one next

Looked at on 26 December 2026, in the documentation of each. Nothing of this is built.

| Channel | Verdict | What decides it |
| --- | --- | --- |
| **GitHub comments** | First, for the factory | An issue is where such a task is born. No package, and it works without a public address by asking for new comments. GitHub does **not** repeat a delivery that failed, so asking is the way in and a webhook could only be the bell. There are no buttons: "yes 128" in a comment is the answer. Only for people on the list and for private repositories at first, because everybody reads along in a public one |
| **Email** | Second, for a person or a small company | Resend signs what it brings, tries again for a day and tells whether SPF, DKIM and DMARC passed. Only `dmarc: pass` from a listed address is heard, and strangers get no answer. A yes is the first line of a reply, never a link, because mail scanners open links. Automatic replies need a stop, or two machines write to each other for ever |
| **Discord** | Third, when somebody asks | A free chat needs a connection that stays open. Without one there are only commands and buttons |
| **Linear** | After GitHub, for a team that plans there | Signs its deliveries, tries again, and has a form for questions |
| **WhatsApp** | Not now | Needs a verified business. Answers outside of 24 hours only from templates, and since October 2026 replies cost money after the first thousand a month. Its terms forbid assistants whose main purpose is AI in many countries, and the rules in the EU are moving |
| **Microsoft Teams** | Not now | A registration in Azure and five packages |
| **SMS and calls** | Not now | Each message costs, and a call is a design of its own |

**Both of the first two need the same two changes.** Our inbox has one conversation for each person. An issue and a thread of mails are places, so a conversation needs a place beside its owner. And the length of an answer has to belong to the channel, because 3,500 letters are a limit of chats.

**A channel for customers is something else.** All of this is for people on a list. Whoever lets strangers write needs an agent without private tools, a budget for each sender and a person who takes over.
