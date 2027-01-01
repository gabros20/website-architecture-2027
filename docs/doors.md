# Who could want what, door by door

Every address of the templates and blocks that answers somebody from outside. For each: who may come in, what somebody else could want there, and what stops them. `bun run check` fails when an address is missing here. That something really stops them is said by a test, and [the audit](audits/foundation.md) names it.

**Who could want something:** a visitor who tries passwords or wants free answers, another customer who wants the data of this one, somebody who was let in once and isn't any more, a page or a mail whose words should lead an agent, and a program that sends the same thing a thousand times. Whoever has the server or its settings has everything, so that is where the secrets at the end of this page begin.

## All full-stack and AI templates, 5 to 7

| Door | Who may | What somebody could want | What stops them |
| --- | --- | --- | --- |
| The functions behind the pages | The signed-in person, a few everybody | The data of somebody else, by another id in the request. To change something from another site | Each asks for the login itself and filters by that person in the query. Only our own pages may call them |
| `/api/auth/$`, `/api/auth/[...all]` | Everybody | To guess passwords, to learn who has an account, to send mails to strangers, to come back with an old link | Five tries a minute, the same words for every address, links that work once and end with the password |
| `/api/session` (Next.js) | Everybody | Nothing. It moves the end of a login that is there | It says nothing back |
| `/api/health` | Everybody | To see whether we are down | It says yes or no, and the reason stays in the log |

## The chat, 6 and 7

| Door | Who may | What somebody could want | What stops them |
| --- | --- | --- | --- |
| `/api/chat` | The signed-in person | Free answers, the answer of somebody else, the same answer twice | The money is put aside before the model is asked. A run of somebody else is "not there". A question has an id and is asked once |
| `/api/files` | The signed-in person | To fill the disk, or to hide orders for the model in a file | A limit for size and number. What a file says is never an order, and what leaves asks first |
| `/api/files/look`, `/api/voice`, `/api/speech` | The signed-in person | Free work for a model | The same money as the chat |

## The assistant, 7

| Door | Who may | What somebody could want | What stops them |
| --- | --- | --- | --- |
| `/api/artifacts/$id` | The person it belongs to, in the frame of the page | To run a script with the login of the reader, or to lead them away | No login reaches the frame, nothing in it reaches the net, and it doesn't open in a tab |
| `/api/connections`, `/api/github` | The person who left from here | To hang their own account on somebody else | The way back knows who left and works once |
| `/api/auth/oauth2/$`, `/api/auth/jwks`, `/.well-known/$`, `/.well-known/agent-card.json` | Apps, when `APPS=on` | To get a login without a yes, to lead our server into its own network | The person sees who asks and where it goes back to. Nobody makes us open an address before they have signed in |
| `/api/mcp`, `/api/agent`, `/api/screen` | An app with the login of a person | What the person didn't allow, or to go on after the person took it back | The login is for one address and one hour. Each call asks whether the person may still act |
| `/api/runs` | The clock | To make us work | `CRON_SECRET` |

## The agent service, 8

| Door | Who may | What somebody could want | What stops them |
| --- | --- | --- | --- |
| `/v1/agents`, `/v1/tasks`, `/v1/tasks/:id`, `/v1/tasks/:id/events` | A key with `read`, or `work` to begin and to delete | The tasks of another caller, more money, an agent that isn't for them | Each query has the caller in it. The key says the agents and the money of a day |
| `/v1/tasks/:id/messages`, `/v1/tasks/:id/stop`, `/v1/tasks/:id/call` | A key with `work` | The same | The same |
| `/v1/tasks/:id/answers`, `/v1/tasks/:id/screen` | A key with `answer`, to look `read` | To say yes in the place of a person | No key of an agent has that right, and a yes belongs to what was seen |
| `/api/ai/v1/…` and `/chat.js` for the visitors of `SITE_URL` | Everybody on that site | Another agent, free answers, the questions of somebody else, to make an answer run something | The request is made new from an id and a text. The agent only reads what everybody may see. A quarter of a day's money for one visitor, half of the places for all |
| `/channels/telegram`, `/channels/slack` | Telegram and Slack | To speak in the name of somebody | The signature or the password of the channel, and a list of people by their number |
| `/health` | Everybody | To see whether we are down | It says yes or no |

## The blocks

| Door | Who may | What somebody could want | What stops them |
| --- | --- | --- | --- |
| `/api/ai/$` of `agents` | The signed-in person | Another agent, more money, the tasks of somebody else | The app says who asks, never the browser |
| `/api/book/<offer>` | Everybody | To take all times, to send mails to strangers | Limits for a visitor, a question that nobody confirms ends, and no name in a mail to a stranger |
| `/api/booking/<key>` | Whoever has the link | To change the booking of somebody else, or to move one for ever | The link is signed, works for one booking and allows five moves a day. Looking changes nothing |
| `/api/forms/<name>` | Everybody | To fill the mailbox, to send mails to strangers | Limits, a field that only programs fill in and that puts a message on the shelf. Mails go only to us |
| `/api/jobs` | The clock, and whoever may look | To make us work, to learn what waits | `CRON_SECRET` |
| `/api/notices` | The signed-in person | To learn what somebody else is told | It gives one number, for whoever asks with their login |
| `/api/ops` | Whoever has `OPS_KEY` | To repair something that isn't on the list | Only repairs that the app names, once each, and each is written down |
| `/api/uploads/<id>` | Whoever owns the file | The file of somebody else, or a file that acts as our page | The owner is part of the question. It only leads on to the store, for a minute, and the store has the browser save the file |
| `/api/v1/projects` of `public-api` | A key of a person | To write with a key that only reads, to go on after the key was taken | The key has a right and an end, and stops with its person |
| `/api/selling` | Everybody, and the payer for their own | A lower price, something for free | The page sends a name, and the price comes from Stripe. Nothing opens before the money is there |
| `/api/stripe` | Stripe | To say that something was paid | The signature, and we ask Stripe ourselves before anything opens |

## When a secret is changed

A secret that may have been seen is changed at once: in the settings, then a new start. What has to be done again afterwards:

| Secret | What ends | What goes on |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | Every login, every link in a mail that wasn't used yet, and the links of guests to their booking. Whoever has a [second step](../shared/fullstack/blocks/second-step/README.md), staff too, can't get in any more until it is turned off in the database. Services that somebody connected in 7 ask to sign in again | Passwords, keys for your API, and in 7 the apps of people: they get a new key for signing by themselves |
| `API_KEY` of the service | The old key. Visitors and Telegram get theirs by themselves with the start | The keys of everybody else, and every conversation |
| A key that somebody was given, as `AGENT_KEY` | `bun run key add <name>` in the service makes a new one in its place, and the old one is over | Its tasks and its money |
| `CRON_SECRET`, `OPS_KEY` | Whoever calls with the old one. Change it there too | Everything else |
| `STRIPE_WEBHOOK_SECRET` | Messages of Stripe, until both sides have the new one. The clock asks Stripe anyway, each hour | Purchases |
| Keys of a provider: models, mail, files | Calls with the old one. Mails wait and are tried again | Everything that is in your database |
| `POSTGRES_PASSWORD` or `OWNER_PASSWORD` | The connections. `deploy/` sets them only when the database is new, so change it there first: `docker compose -f deploy/compose.yml exec db psql -U postgres app`, then `\password app` or `\password owner` | Everything in the database |

The first row is tested in the login and in 7. Two servers that run side by side need the same secret, so change it on both.

## What is open

- **A key that doesn't exist** is refused and rings nowhere. It is too long to be guessed. Wrong passwords ring from a hundred in an hour on, with the block `watch`: whoever takes a thousand addresses gets past the five tries a minute.
- No firewall and no protection against a flood of our own. Take that of your host or of a CDN, and name it in `TRUSTED_PROXIES`.
