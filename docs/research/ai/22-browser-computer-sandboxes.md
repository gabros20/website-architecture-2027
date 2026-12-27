# A browser in the sandbox, other sandboxes, and driving a computer

26 December 2026. Three questions: can the factory see the pages it builds, is there a better sandbox than ours, and should an agent use a whole computer? Marks: **tried** here, **read** in documentation or code, **claimed** by a vendor. Prices and versions are from that day.

## The browser: built

`SANDBOX_KIND=web` gives every sandbox Chromium and Vercel's `agent-browser`. A builder opens the page it has changed, clicks through it, reads its errors and looks at it. So does the reviewer.

| What we tried | What came out |
| --- | --- |
| The browser tests of `1-vite-vanilla` in a sandbox | 70 of 70 pass, without a download: Playwright finds Chromium where it looks for Chrome. So `--check "bun run ci"` tests real pages now, and no model has a say in that |
| A page, opened by one command and used by the next | First page 0.9 s, everything after that about 0.05 s. The browser stays between commands |
| The way out | Closed as before. `https://example.com` fails, only the package registries open while a command has the network |
| Chromium in gVisor, without any rights | Works: first page 1.1 s, a screenshot 0.05 s. gVisor of today, in a container made for this test, on arm64. Not with our runner around it, because Docker on this machine has no gVisor |
| Size of the image | 1.2 GB instead of 0.4 |

**Words first, pictures second.** A list of what can be used on a page costs a few hundred tokens and names things exactly. A picture is for what words can't say: whether something overlaps, or looks broken.

**The picture never enters the conversation.** `look_at` shows it to the small model that already reads pictures in the templates, with a question, and the agent gets words. Then not every later call pays for the picture again, notes and the cache work as before, and a model without eyes can build pages too. The price is that whoever builds doesn't see for itself, so the question has to be a good one. The other way, a picture as the result of a tool, also fails with models on your own server: the package for them sends it as text unless a flag is set (read, `@ai-sdk/openai-compatible` 3.0.109).

**On Vercel** its registry takes the same image (read). Our two lines for it ran only against a stand-in, and the documentation doesn't say whether an image of Alpine works there.

## Other sandboxes: E2B, and Kata by a setting

We looked at more than twenty. gVisor on your own server and Vercel stay, and a day later E2B came along, for whoever hosts on their own and wants a small machine around each sandbox.

| Option | Verdict | Why |
| --- | --- | --- |
| [Kata Containers](https://katacontainers.io) | **Try it first, when code of strangers has to run on your own server** | A small machine around each container. The runner takes any runtime Docker knows (`SANDBOX_RUNTIME`), so it may need no new code. It needs KVM, which a cheap cloud server doesn't give, and nobody has tried our runner with it |
| [E2B](https://e2b.dev) | **Built on 27 December, see below** | Firecracker, $0.05 for a vCPU hour, and the same client for its cloud, for [its version for one server](https://github.com/e2b-dev/runtime/blob/main/self-host.md) and, as claimed, for CubeSandbox |
| [CubeSandbox](https://github.com/TencentCloud/CubeSandbox) | Watch | Small machines on a cheap server without KVM, with a kernel of its own for the host. Two serious holes since August, one of them up to root on the host |
| Cloudflare, Modal, Fly Sprites, Northflank, Blaxel, Morph | No | Only in their clouds, and nothing that Vercel or E2B doesn't have |
| Daytona, Runloop | No | The open version of Daytona is archived. Runloop's address leads to OpenAI now |
| microsandbox, smolvm, BoxLite, OpenSandbox | No | Young, need KVM, or bring a server of their own |
| Docker Sandboxes, Apple `container` | No | For a person's own machine. No client for programs |
| just-bash, `srt` of Anthropic | No | Neither puts a wall around a whole computer |
| One interface for all: the sandbox of AI SDK, ComputeSDK | No | The first may change with every patch and can't find a command again after a crash, which ours has to. The second leads through the server of its maker by default |

**What E2B needed from us.** It is the same `Box` with its seven functions, about 120 lines, and its client only loads for whoever chooses it. Four things were missing or different, and each has a test:

| E2B | We |
| --- | --- |
| Two machines can have the same name | After making one we look again. Whoever isn't the older one deletes its own and takes that one |
| It forgets how a command ended after 30 seconds, and our servers may look later | Each command writes its output and its end into a folder of its own |
| With a list of allowed hosts it opens a name server, through which data can leave | The list of name servers is empty, and the four names stand in `/etc/hosts`. On a small Linux an unknown name then took ten seconds to fail, and one line makes it one second |
| It is billed for as long as it runs | It rests 12 minutes after the last command and keeps its files for a week |

Tested: with a stand-in for its client, once fast and once with a real Linux container behind it. Read: that its open version for one server knows every option we use. Not tried: E2B itself.

**Found on the way, and repaired:** on Vercel a command with the network could leave a program running that kept it. Our own runner cuts such connections, Vercel's rule only changed with the next command. Now whoever sees the command end closes it.

## Driving a computer: a browser yes, later. The rest no

**A day later we built it after all,** as the next step of the same sandbox: see [23-computer](23-computer.md). What follows is what we thought before.

| What | Verdict | Why |
| --- | --- | --- |
| **A browser that acts for a person** on real websites | Worth building when somebody needs it. The design is below | Search and `open_page` cover reading. Forms and pages made of scripts are what is missing |
| **A whole Linux desktop** with mouse and keyboard | Not now | Only for a program that has neither an API nor a website. The best models finish 58% of the long tasks in OSWorld 2.1 (claimed by Anthropic about its own). Images for it have 1 to 8 GB |
| **The person's own computer** | Never from this service | A server that moves somebody's mouse is a way in for whoever takes the server. Local tools do that: Claude in Chrome, cua-driver, agent-desktop |

**Why not the finished tools of the providers?** Anthropic has a toolset for browsers with 27 tools, which adds 6,600 tokens to a request, and one for a desktop with 17. OpenAI and Google have their own. They don't work through OpenRouter's package, and none of them knows our rules for what has to be asked. Their advantage is a filter that looks for commands hidden in pages. In Anthropic's own test new attacks still worked on Opus 5.6 in 6% of the cases and on Sonnet 5.6 in 19%, without its extra protection (claimed). With open models it was about a third to two thirds (claimed, another test).

So the rule is the same as everywhere here: assume that a page wins sometimes, and make sure that it gains nothing.

### The design, when somebody needs it

1. **Looking first.** Tools of our own over `agent-browser`: `web_open`, `web_read`, `web_click`, `web_look`. Code writes the commands, the model only fills in an address or a number. Everything read counts as words of strangers.
2. **A sandbox of its own** for each conversation, never the one with a project in it. It reaches the hosts that the agent's file or a person names, and neither a model nor a page can add one. The runner has to look up the name itself and refuse addresses in private networks: today it only knows four fixed hosts, so that isn't needed yet.
3. **Sending is what asks.** The browser refuses every request that isn't a plain read, except while a `web_submit` runs that a person has agreed to. A click can't be judged beforehand, a request can. The question shows the host, the button and all fields. If the page looks different after the yes, it asks again.
4. **Signing in is for people.** The model never gets a password. A person takes over the window for that, which needs a way to show it, and that is the largest part of the work. Until then it works without accounts.
5. **A CAPTCHA is an end.** The agent says so and stops.

Tests for all of that need no paid model: a script as the model, a page that lies, and a model that obeys it.
