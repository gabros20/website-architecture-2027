# Small details: our engine against the code of others

25 December 2026. Six readers went through the code of eve, Hermes, pi (with `durable`), OpenClaw, OpenBot, OpenMausBot, Rakazo, Nod, Gastown, Paperclip, Symphony and open_deep_research, one topic each, with our code beside it. At the same time 22 attacks ran against our engine with a model that misbehaves. `tested` means that we saw it fail here, `read` means it follows from the code.

**What it came down to:** the big decisions hold: rows as the memory, leases with a number, a hold before each call, code that decides. What was missing is what others learned from real use. Our scripted model was too well behaved to show it.

## Work list

State: `done`, `open`, or `no` with the reason.

### 1. The call of the model

| # | Detail | Seen in | Found | State |
| --- | --- | --- | --- | --- |
| 1.1 | One short overload, rate limit or broken connection ends the whole task | pi `provider-retry.ts`, eve `call/retry.ts` | tested | done |
| 1.2 | A stream that goes silent holds the task forever | eve `attempt-helpers.ts`, OpenClaw `llm-idle-timeout.ts` | tested | done |
| 1.3 | An unknown tool or broken JSON ends the task as `done`, and the model never hears why | pi `agent-loop.ts` | tested | done |
| 1.4 | An empty answer, a refusal or a half sentence counts as `done` | eve `default-policies.ts` | tested | done |
| 1.5 | "Request too long" stays forever | pi `overflow.ts` | tested | done |
| 1.6 | Two calls with one id crash the task, the same id later gives the old result | eve `unique-call-ids.ts`, Hermes `turn_tool_validation.py` | tested | done |
| 1.7 | A NUL character in a result crashes the task again and again | pi durable `migrations.ts` | tested | done |
| 1.8 | A call cut off by the longest answer ends the task, and the comment says otherwise | pi `agent-loop.ts` | tested | done |
| 1.9 | Ids and names of one provider refused by the next | Hermes `message_sanitization.py` | read | done |
| 1.10 | Notes that were cut off count as whole | pi `compaction.ts` | read | done |
| 1.11 | Instructions and tools have no place of their own in the cache | pi `anthropic-messages.ts` | read | done |

### 2. The server

| # | Detail | Seen in | Found | State |
| --- | --- | --- | --- | --- |
| 2.1 | Stop in the middle of a turn: the remaining tools still run, a helper starts after the stop, the task waits instead of ending | pi `agent-loop.ts`, Hermes `tool_executor.py` | read | done |
| 2.2 | A deployment during a long call counts as a crash, four of them end the task | Hermes `run_shutdown.py` | read | done |
| 2.3 | A stopped task that nobody works on yet stays `working` until there is room | ours | read | done |
| 2.4 | A client on a dead connection waits forever | eve `open-stream.ts` | read | done |
| 2.5 | No index on the conversation of a run | ours | read | done |
| 2.6 | A line in the log doesn't say which task | Symphony `orchestrator.ex` | read | done |
| 2.7 | In production without a key the script answers strangers | ours | read | done |
| 2.8 | One caller with 500 tasks makes everybody else wait | Symphony `config.ex`, Paperclip | read | done |
| 2.9 | An agent or tool that is gone is left out without a word | pi durable `task_outdated` | read | done |
| 2.10 | On the local database a task that kills the server does so forever | pi durable | read | done |
| 2.11 | The pieces of finished answers stay forever | Paperclip | read | done |

### 3. What the model sees

| # | Detail | Seen in | Found | State |
| --- | --- | --- | --- | --- |
| 3.1 | A second cut removes what the first one arranged: the end of a command's output, the way to the next part of a page | pi `truncate.ts` | read | done |
| 3.2 | The same call with the same result, again and again | Hermes `tool_guardrails.py` | tested | done |
| 3.3 | A file with one endless line: the hint names the same line again | pi `tools/read.ts` | read | done |
| 3.4 | Editing a file with Windows line ends never finds the place | pi `edit-diff.ts`, eve `edit-file.ts` | read | done |
| 3.5 | A tool that changes something and answers too late: "no answer" sounds like "nothing happened" | ours, as after a crash | read | done |
| 3.6 | Only the end of a long output is left, not its first error | pi `tools/bash.ts` | read | done |
| 3.7 | The model doesn't know that its steps or money are nearly gone | Hermes `conversation_loop.py` | read | done |

### 4. Teams, research, factory

| # | Detail | Seen in | Found | State |
| --- | --- | --- | --- | --- |
| 4.1 | A helper without money left gives nothing back | Hermes `chat_completion_helpers.py` | read | done |
| 4.2 | Helpers may spend everything, and the parent can't write the answer | our own report 15 | read | done |
| 4.3 | The check is never tried on the untouched project | Gastown `mol-refinery-patrol` | read | done |
| 4.4 | A failed build leaves nothing behind | Gastown | read | done |
| 4.5 | `--force` overwrites what a person added to the pull request | Gastown `tap_guard_dangerous.go` | read | done |
| 4.6 | One flaky test sends the builder after a mistake that isn't there | Gastown `engineer.go` | read | done |
| 4.7 | A team started again can't try a dead step again | Symphony | read | done |
| 4.8 | A long result of a helper loses its end | Hermes `results.py` | read | done |
| 4.9 | A true quote with a link in it counts as invented | Hermes `citation_ledger.py` | read | done |
| 4.10 | A wrong quote is dropped, although our page says it goes back | ours | read | done |
| 4.11 | An answer cut off by its length loses its first half | ours | read | done |
| 4.12 | A researcher knows only its part, not the question nor the other parts | open_deep_research, Anthropic | read | done |
| 4.13 | The date of a page and its real address never reach the model | OpenClaw `web-search-output.ts`, `web-fetch.ts` | read | done |
| 4.14 | The writer comes last and finds no money | ours | read | done |
| 4.15 | `[1, 2]`, no source at all, one address under two numbers | ours | read | done |
| 4.16 | "Couldn't check" counts as "invented" | Hermes `grounded-citations` | read | done |
| 4.17 | A search service that says "one moment" ends the search | Brave | read | done |
| 4.18 | A page that needs JavaScript looks empty | OpenClaw `web-fetch-thin-content.ts` | read | done |
| 4.19 | Nobody sees what a team cost | Hermes `results.py` | read | done |

### 5. Safety

| # | Detail | Seen in | Found | State |
| --- | --- | --- | --- | --- |
| 5.1 | `agent yes` also says yes to questions that came after you looked | OpenClaw `system-run-approval-binding.ts` | read | done |
| 5.2 | A yes can be used up to a week later | OpenClaw `exec-approval-manager.ts` | read | done |
| 5.3 | Characters that show nothing, and empty lines that push the rest out of sight | Hermes `redact_approval_display.py` | read | done |
| 5.4 | The terminal prints control characters of a stranger | Hermes `ansi_strip.py` | read | done |
| 5.5 | A tool that doesn't say what it brings counts as harmless | ours | read | done |
| 5.6 | The network of a sandbox stays open after the command | ours | read | done |
| 5.7 | A path like `[id]` can't be read from the sandbox | curl | read | done |
| 5.8 | Hidden characters in a skill or a memory that a person approves | Hermes `skills_guard.py` | read | done |
| 5.9 | The words of a link hide where it goes | ours | read | done |
| 5.10 | A box to tick, "don't ask again", without any effect | ours | read | done |
| 5.11 | An endless output on Vercel fills our memory | ours | read | done |
| 5.12 | Nobody can see who said yes | ours | read | no: only the owner of a task can answer it |
| 5.13 | A host inside our network is open on every port | ours | read | no: a host can be written with its port, and `.env.example` says so now |

### 6. Our own new code, read by somebody else

Three agents who hadn't written any of it read the finished work, one after the other, and looked for faults. The first found eleven, the second twelve and the third two small ones. One of those 25 was wrong (6.9). The rest is mended, nearly all with a test that fails without the change. The heaviest ones:

| # | Detail | State |
| --- | --- | --- |
| 6.1 | A warning of git in the sandbox counted as "too many changes", and the paid work of a builder was gone | done |
| 6.2 | "able to ship" was proven by a page that says "unable to ship" | done |
| 6.3 | Two helpers can give their questions the same number, and one `yes` answered both | done |
| 6.4 | A team started again counted its tries from one, and paid for answers it had taken already | done |
| 6.5 | A call that broke off while its input was still coming was free in our books | done |
| 6.6 | What a person wrote into a task that ended early was never read | done |
| 6.7 | A program lost its right to run when an agent changed it | done |
| 6.8 | Whoever waited for a helper that somebody removed waited for ever | done |
| 6.9 | A background program keeps the output of its command open for ever | no: Docker closes it two seconds after the command ends, measured |

## What we don't copy

- **Long lists of error texts** (pi, about 40 in Hermes). The number of the provider says enough, plus a few words for "too long".
- **Repairing broken JSON** of a call (Hermes, OpenClaw). Half a file would be written as if it were whole.
- **Edits that match roughly** (pi). An exact match with a better error is safer.
- **A guard that stops repeating calls with many thresholds** (Hermes). One sentence for the model is enough to begin with.
- **Recognising dangerous commands by their words** (Hermes, OpenClaw). They run on your own machine, ours run in a sandbox.
- **12,000 lines for helpers in the background** (Hermes). Rows and `comeBack` cover the same crashes.
- **A summary of every search result by a model** (open_deep_research). A call for each page, and no quote can be checked any more.
- **Ending the research at any error** (open_deep_research has `or True` in that place).
