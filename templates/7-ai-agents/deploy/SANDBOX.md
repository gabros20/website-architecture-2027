# Sandboxes

An agent can run code. That code was written by a model, sometimes after reading what strangers wrote, so it never runs on the server of the app. Without a sandbox there is no code.

## Which one

| You have | Take | The wall |
| --- | --- | --- |
| A server, also a small one in a cloud | Your own server, below. Nothing else to pay | gVisor: a second kernel, written in Go, between the code and yours |
| A server with KVM (`ls /dev/kvm` shows it), and code of strangers | The same with Kata, or E2B on that server | A small machine with a kernel of its own |
| No server, an app on Vercel | Vercel | A small machine, in their cloud |
| No server, an app elsewhere | E2B | A small machine, in their cloud |

An agent doesn't notice which one it is. All of them do the same seven things: put files in, unpack, read, start a command, look at it, end it, delete everything.

## Vercel

Set `SANDBOX=vercel`. Each conversation and each task gets a small machine of its own. It stops when nobody uses it and Vercel bills it by use.

## Your own server

Each sandbox is a container in [gVisor](https://gvisor.dev): a program that stands between the code and the kernel of your server. Plain Docker shares the kernel, and one hole in it would be enough. So the runner doesn't start without gVisor.

1. Install it, on Debian or Ubuntu:

   ```bash
   curl -fsSL https://gvisor.dev/archive.key | sudo gpg --dearmor -o /usr/share/keyrings/gvisor-archive-keyring.gpg
   echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/gvisor-archive-keyring.gpg] https://storage.googleapis.com/gvisor/releases release main" | sudo tee /etc/apt/sources.list.d/gvisor.list
   sudo apt-get update && sudo apt-get install -y runsc
   sudo runsc install && sudo systemctl reload docker
   docker run --rm --runtime=runsc hello-world
   ```

2. Add `SANDBOX_KEY` to `deploy/.env`. Create it with `openssl rand -hex 32`.
3. Name both files whenever you deploy:

   ```bash
   docker compose -f deploy/compose.yml -f deploy/sandbox.compose.yml up -d --build
   ```

What is in a sandbox stands in `sandbox/Dockerfile`: Bun, Node, Python and git.

### With a machine around each one

[Kata Containers](https://katacontainers.io) puts each sandbox into a small machine. It needs KVM, which a cheap cloud server doesn't give. The runner takes any runtime that your Docker knows:

1. Install Kata 4 and add it to `/etc/docker/daemon.json`, then `sudo systemctl restart docker`:

   ```json
   { "runtimes": { "kata": { "runtimeType": "/opt/kata/bin/containerd-shim-kata-v2" } } }
   ```

2. Put `SANDBOX_RUNTIME=kata` into `deploy/.env` and deploy again.

Kata ignores the limit of 1,000 processes, so there only the memory stops a program that starts others without end. This is from its documentation of December 2026. We have no server with KVM, so we haven't tried it.

## E2B

Its cloud, or [the same on your own server with KVM](https://github.com/e2b-dev/runtime/blob/main/self-host.md). Each sandbox is a small machine that rests after 12 minutes without use, keeps its files for a week, and then goes.

1. Set `SANDBOX=e2b` and `E2B_API_KEY`. For your own server also `E2B_API_URL` and `E2B_SANDBOX_URL`, which its installation shows you.
2. Build a template from the image of this folder, because E2B's own has no Bun. Push the image to a registry, then run this once with the same settings:

   ```bash
   docker build --platform linux/amd64 --target box --tag <registry>/box:1 deploy/sandbox && docker push <registry>/box:1
   bun -e 'import { Template } from "e2b"; await Template.build(Template().fromImage("<registry>/box:1"), "box", { cpuCount: 2, memoryMB: 4096 })'
   ```

3. Set `SANDBOX_IMAGE=box`.

E2B usually opens a way to a name server together with the registries, and data can leave through the names that somebody asks for. Ours is closed: the sandbox has the few names it needs in a file. What we do inside such a machine is tested in a real Linux. E2B itself, its cloud and its version for your server, we haven't tried.

## With a browser

For agents that build web pages. They open a page, use it, read its errors and look at it, and tests with Playwright run too. The image has 1.2 GB instead of 0.4.

**Your own server:** put `SANDBOX_KIND=web` into `deploy/.env` and deploy again with both files and `--build`. Chromium runs without its own sandbox in there, because it is inside one already.

**E2B:** build the template with `--target web`.

**Vercel:** its registry takes the same image. In the folder of your project, once:

```bash
vercel link && vercel vcr login docker
docker build --platform linux/amd64 --target web --tag vcr.vercel.com/<team>/<project>/box:1 deploy/sandbox
docker push vcr.vercel.com/<team>/<project>/box:1
```

Then set `SANDBOX_IMAGE=box:1`. We took this from Vercel's documentation of 26 December 2026 and haven't tried it. The image is Alpine, and Vercel doesn't say whether that works.

To look at a picture, `look_at` asks the small model that sees: one of the provider whose key you have, or `PICTURE_NAME` on your own server. Without one, agents still read the page and its errors.

## A computer with a screen

For agents that use programs the way a person does, with the tools `computer` and `press` of the agent service. It needs your own runner. The image has 1.9 GB, with a browser, a text editor, files and a terminal.

1. Put `SANDBOX_KIND=desk` into `deploy/.env` and deploy again with both files and `--build`. Programs that your agents need go into the stage `desk` of `deploy/sandbox/Dockerfile`.
2. `COMPUTER_HOSTS` is what it may reach: `example.com,*.example.org`, or `*` for everything public. Without it, it reaches nothing. Addresses inside your network are never among it. Only https goes through.

**The agent reads the screen instead of looking at it.** Programs describe themselves for people who can't see, and any model can read that. For the rest it asks the model that sees, which has to be there as for `look_at`.

**A person can watch and take over** with `bun run watch`. The agent waits until they give it back, or have done nothing for a minute. It gets no picture and no words of the screen during that time. But it is the agent's computer: a program that it left running could still read along, and whatever somebody signs in to is open to it afterwards. So sign in with an account that you made for the agent, never with your own.

**Buttons that buy, send, publish or delete** wait for a yes when the computer can reach something. We know them by the words on them, in English and Hungarian. A button with a picture on it, or a page that wants to deceive, gets past that. What must never happen belongs outside of `COMPUTER_HOSTS`.

**It stays two hours** after the last use instead of ten minutes, because whoever has to say yes may be at lunch. Files and signed-in pages stay after that, open windows don't.

On your own machine you get an assistant with a computer of its own beside yours, without gVisor, see the top of `sandbox.compose.yml`. We tested all of this in ordinary Docker. In gVisor and Kata we haven't, and one report says that a program like ours couldn't type in gVisor.

## What a sandbox can't do

- **Reach anything,** except for a computer to which you gave hosts. Its network leads to the runner and nowhere else. A command that asks for the network gets through to the npm and Python registries, and to no other host. Change the list with `SANDBOX_HOSTS`.
- **See a secret.** None of ours is ever put into it.
- **Take the machine.** 4 GB of memory (`SANDBOX_MEMORY`), 2 processors, 1,000 processes, 10 minutes for a command, 10 sandboxes at once (`SANDBOX_MOST`). When one more is needed, the one that rested longest stops and keeps its files. It may write only into its own folder. More than 5 GB in there deletes it. That is checked once a minute, so leave room on the disk.
- **Stay forever.** After ten minutes without use, two hours with a screen, the container goes and the folder stays. After a week the folder goes too.

A program with access to the registries could put words into the name of a package it asks for. That is a narrow way out, so the network counts as one: a conversation that has read private data and words of strangers asks a person first.

## Taking it away

A runner that starts again finds its sandboxes, so stopping it leaves them alone. When you remove it for good, remove them too. Everything it made carries the label `box`:

```bash
docker ps -aq --filter label=box | xargs docker rm -f
docker network ls -q --filter label=box | xargs docker network rm
docker volume ls -q --filter label=box | xargs docker volume rm
```

## What the runner may do

It holds the socket of Docker, which is as much as root on the server. That is why it is a program of its own in one file (`sandbox/runner.ts`), only the app reaches it, and every request needs the key. On a separate small server it could harm even less: run the same file there and give the app its address.
