# Sandboxes

An agent can run code. That code was written by a model, sometimes after reading what strangers wrote, so it never runs on the server of the app. Without a sandbox there is no code.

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

## What a sandbox can't do

- **Reach anything.** Its network leads to the runner and nowhere else. A command that asks for the network gets through to the npm and Python registries, and to no other host. Change the list with `SANDBOX_HOSTS`.
- **See a secret.** None of ours is ever put into it.
- **Take the machine.** 4 GB of memory (`SANDBOX_MEMORY`), 2 processors, 1,000 processes, 10 minutes for a command, 10 sandboxes at once (`SANDBOX_MOST`). When one more is needed, the one that rested longest stops and keeps its files. It may write only into its own folder. More than 5 GB in there deletes it. That is checked once a minute, so leave room on the disk.
- **Stay forever.** After ten minutes without use the container goes and the folder stays. After a week the folder goes too.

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
