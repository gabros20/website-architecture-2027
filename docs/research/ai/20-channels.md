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
| Which one first | Telegram | One token, one number for each message, no sign-in for an app, no answer within three seconds. Slack is next when a team asks for it |
| Library | None | See 1 above. Its queue, locks and tables would stand beside ours |
| Table for what comes in | None, although we had planned one | Telegram repeats a message until it hears yes. So the task itself is written before the yes, in one transaction |
| Table for what goes out | One row for each message | Order, tries, and "not before" when Telegram is busy |
| Webhook or asking | Both, with the same code behind them | A webhook lets any number of servers answer. Asking works on a laptop, which has no address |
| Text that appears word by word | No | Telegram allows about one message a second in a chat. "Is typing" says enough |
| Its format for markdown | No | It opens the address of every picture by itself. That is a way out for private words |
| Groups | Not yet | Everybody there would read what one person's agent answers. They need an owner and a memory of their own |
| Files, pictures, voice | Not yet | The service has no place for files. `7-ai-agents` has |
| Pairing codes, links to accounts | No | A list of numbers is enough for a service that one person or team runs |

## Agents that talk to agents

Inside one service there is nothing to add. An agent asks others by name (`ask_agent`), waits without holding a server, pays from its own budget, and a ring of agents stops the start. Free messages between agents bring loops: OpenClaw needed a guard for bots that answer each other, and a depth limit. In our teams a program stands between them, and none of them can step on another's work, because each has a conversation and a sandbox of its own.

**With an agent of somebody else** it would be a member of a team with an address and a key from the settings, called with a task whose id comes from the call. What has to be decided then: it gets no team of its own from us, its answer counts as the words of a stranger, its costs are booked on whoever asked, and there is an end to waiting. `7-ai-agents` speaks A2A towards the outside already. For the service it comes when somebody has a real second agent.
