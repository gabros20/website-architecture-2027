# Heavy work, several services, and knowing that they run

What is missing for a service that reads scans, for a chain of steps over several services, and for searching in the documents of a company. And how somebody hears that one of them stands still. Written 1 January 2027, from our code, from a [second opinion](research/second-opinion-2027-01-01.md) and from the documents of the projects named here. **Status: section 4 is partly built, the rest is proposed.** `counted` means our own code, `tried` means we ran it, `read` means documents or source code, `opinion` is a judgement.

## 1. Where work runs

| The work | Where | Today |
| --- | --- | --- |
| takes seconds, and may be done twice | block `jobs`, inside of the app | built |
| takes minutes, for one app | block `work`: a second process of the same project | proposed |
| opens files of strangers, needs other hardware, or serves several apps | `9-work-service`, with the same addresses | proposed |
| a model decides what comes next | `8-agent-service` | built |

**The middle one first.** It has the same tables and the same promise as the service, and no second deployment. Vercel has no second process, so there an app uses the service.

**It isn't a part of the agent service.** A converter needs no conversation, no model and no yes of a person, and runs bring all three along (counted). What is good in there is copied: a worker takes work for a limited time, and one that comes back too late can't save anything any more.

### What `work` promises

**One result for each piece of work, though it may be tried several times.** More can't be promised.

1. The app makes the id. The same id with the same content is the same work. With other content it is refused (409).
2. Each try has a number. Only the newest may save a result.
3. Each try writes files under its own name. The result points to them, in one transaction with "done" and with the message to the app.
4. The version of the program is written down, and a second try uses the same one.
5. Progress is what was counted, never a guess.

| Address | What it does |
| --- | --- |
| `GET /v1/processors` | what it can do, and the limits |
| `POST /v1/work` | takes it and answers 202 at once. 429 when it is full |
| `GET /v1/work/:id` | waiting, running, done, failed or stopped, with progress and result |
| `POST /v1/work/:id/stop` | may be called twice |
| `DELETE /v1/work/:id` | deletes the files of the result |

The app asks, or gets a signed message. A message can be lost, so asking has to be enough.

**A processor** is a folder with an image, its limits and examples that are its test. It gets one file, its options and an empty folder. No database, no key, no network, no Docker socket. What comes out is checked before anybody sees it, because the file came from a stranger.

**Reading scans** would be the first one. Tesseract and PaddleOCR are free for every use, run without a graphics card and know Hungarian (read, not tried). HunyuanOCR may not be used in the EU, and the weights of Surya and Marker have limits for companies (read). "Many languages" in a model card says nothing about ő and ű, so our own scans decide. Today a model reads scanned pages in `6-ai-chat`, and that is enough until it is too much or may not leave the house.

## 2. A chain of steps

Upload, read, cut, compute meanings, let a person look, publish. **Postgres and the blocks are enough for that.** A row for the document and a row for each step, and each step saves its result together with the job for the next one.

- **One side tries again.** The service repeats its own tries, the app has the deadline. Two layers that each try five times make 25.
- **A step can be done again alone.** It gets a new number, what was before it stays, what came after it is no longer valid. New meanings need no new reading, a new reading needs new meanings.
- **A yes is for exactly what was shown.** When the content changes, it has to be given again.
- **Taking back has to be thought of for each step.** A draft is deleted, a mail that went out needs a second mail.

`8-agent-service` has such steps already for flows with a model (`runFlow`). They stay there.

**When we would take something else.** Not for one chain. When the second product needs the same waiting, repeating and taking back, we run the same tests against ours and against DBOS (a library, only Postgres). Temporal is for several languages and releases that run for months, Hatchet for many machines that share work. For a better queue alone pg-boss comes first ([D28](../wiki/decisions.md)).

## 3. Searching in documents

`6-ai-chat` and `7-ai-agents` have most of it (counted): reading PDF, Office and pictures in the browser, cutting at headings, search for words in English and Hungarian, search for meanings, both joined, quotes with a page, and questions with known answers to measure it.

**It knows one owner, and a document without a past.** That is what a company needs more of:

| Part | What is missing | Why before better search |
| --- | --- | --- |
| The document | An id that stays, versions, where it came from, when it was read and by what | Without it nobody knows whether an answer is out of date |
| Rights | The condition stands in both searches **before** the best are chosen, and again when a passage is opened | Chosen first and hidden later, the good hits are missing, or the words of somebody else are in the answer |
| Taken away | A conversation keeps what it has quoted (counted). So it belongs to one project, and closes with it | Deleting a file doesn't delete it from an old answer |
| Meanings | A new model computes beside the old one, and everybody changes at once | Numbers of two models can't be compared |
| Measuring | Was the right passage among the first ten, and was nothing forbidden? | A true quote can still be for a wrong claim |

We don't need: a second database for meanings, a framework that reads everything, a model that sorts the hits before a measurement shows that the order is the problem. Looking at every passage somebody may see took 0.14 seconds for 100,000 (tried). An index is faster and can miss hits behind a condition.

**An agent asks the app.** The documents stay there, with their rights. The agent service gets an address for searching and no copy.

## 4. Knowing that it runs

| What happens | Who notices | What is missing |
| --- | --- | --- |
| The program ends | Docker starts it again (tried) | |
| **It hangs** | Until 1 January nobody: Docker only wrote `unhealthy` (tried). Now the health check ends it after three times without an answer, and it starts again. While only the database is away it stays up. `bun run images` tries both with every image | |
| The clock of the jobs stands still | Until 1 January nobody, when one look never came back. Now the next one begins after five minutes (tried) | |
| Work lies there | `jobs` after 15 minutes, `watch` for what is wrong without an error | The same for `8` and for `work`: how old is the oldest, when was the last progress |
| **The whole machine is gone** | Nobody in it can say so | A look from somewhere else, each minute, and a call when the look itself stops |
| The alarm reaches nobody | Nobody | `bun run alarm`: sends one on purpose. And a server in production without an address for alarms says so when it starts |
| Something broke, and an agent could mend it | `ops`, with the flow `incident` in `8` | The key in the guide couldn't read the report, so a person always heard "can't be reached". Mended on 1 January |
| Everybody hears the same thing ten times | `faults` and `watch` tell each once | One list of open alarms, with "I am at it" and "it is over" |
| Where did this request go? | Each has a number, also its jobs and mails | The number goes along to the other service and back |

**The rule for starting again:** only the host does it, only when there is no answer at all, and never because something behind it is away. Otherwise one sick database starts ten services again and again.

**The look from outside** can be [Gatus](https://github.com/TwiN/gatus) or [Uptime Kuma](https://github.com/louislam/uptime-kuma) on another machine, and [Healthchecks](https://healthchecks.io/docs/) calls when a sign of life stops coming. All three can be hosted by yourself. We don't write one.

**Several services on one server** don't fit yet: each of our projects takes ports 80 and 443 (counted). One Caddy in front and a database with its own user for each is card 10.13.

## 5. Seeing how it hangs together

`bun run map --open` draws every project with all blocks in it: who calls what, which job is queued and who does it, which setting is read, which table is filled, which address answers. `bun run check` refuses a connection that leads nowhere.

Ordinary tools see only imports. Here the important ties are names in a text: `later(tx, "formMail", …)` and a function called `formMail` in another file. We broke six such ties on purpose, and it found all six (tried). On the same project graphify found 753 of 1,446 imports and 14 that don't exist, dependency-cruiser found 1,445 and none of the names, and knip and fallow find files and functions that nobody uses (tried).

**What it can't see:** whether two sides mean the same. The key of `incident` existed, the address existed, both compiled, and the answer had nothing in it. Only a test with the real other side finds that.

## 6. What we don't build

A bus for events. A workflow product. An application that runs all others. An agent with the right to start servers again. A promise that something outside happens exactly once.
