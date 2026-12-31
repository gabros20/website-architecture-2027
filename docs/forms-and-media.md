# Forms, images and video for client sites

What we should use for contact forms, uploads and video, and who runs it. Written 28 December 2026. **Status: forms are built, also for many static sites with one app. Files and video are proposed.** `measured` means we ran it here, `read` means official docs, prices or source code on 27 December, `opinion` is a judgement.

## 1. The answer

These are three different jobs. Only one of them needs a service of ours.

| Job | Take | Who runs it |
| --- | --- | --- |
| Contact forms of static sites | One small service for all clients, made from our own full-stack template | We do |
| Contact forms of a full-stack app | The same code as a block, inside the app and its own Postgres | The app |
| Images and films of a site | Files in object storage (Cloudflare R2, EU), one bucket per client, made ready when we publish | Nobody |
| Pictures that users upload | The block `uploads`, with a check and fixed sizes added | The app |
| Videos that users upload | Bunny Stream, when the first project needs it | They do |

**No company hub, and no service that does all three.** Forms need a database, retries and somebody who answers alarms. Images and films need none of that once they are files. In one service, a video that fills the disk would stop every client's contact form.

## 2. The ladder

| Step | The need | Take |
| --- | --- | --- |
| Address | Somebody wants to write to the client | An email address and a phone number on the page. They stay on every later step, because they work when the form doesn't |
| Bought form | One site, no server, or a client who wants nothing from us | Forminit: data in Ireland, 250 messages a month free with one recipient, $19 a month for 5,000 (read) |
| Our service | Several static sites, and we want one place that never loses a message | Section 4 |
| Own app | The project has a server and a database already | The block in the app |

## 3. Four ways to run it

| | Good | Bad |
| --- | --- | --- |
| Bought, per job | Nothing to run | Forms: separate workspaces per client cost $99 a month at Forminit. Basin, Formspree and Web3Forms keep data in the US (read) |
| Own function in every static site | No shared failure | Without a database a message is lost when the mail fails. With one, every small site has a database to look after |
| **One service for forms, files for the rest** | One place to update, watch and back up. Clients can see their own messages | When it is down, the forms of all clients are down |
| One hub for everything | One login | See below |

**Macro** ([macro-inc/macro](https://github.com/macro-inc/macro), 7,233 stars, AGPL-3.0) is a workspace for your own team: mail, chat, documents, tasks, CRM. Its list of features has no forms for client websites and no media delivery. Its compose files start Postgres, Redis, Kafka and OpenSearch, and its test setup about 14 services beside them (read). It may be a good tool for the studio. It is no base for this.

**Hovod** ([Synapsr/Hovod](https://github.com/Synapsr/Hovod), MIT) is the closest thing to a Mux of one's own. It needs MariaDB, Redis and S3, had 73 stars and is ten months old (read). For our films, files do the same job.

**Form backends:** the five we read are small. FormBee keeps no message when its mail fails, and FormZero, Formbase and dsforms store it but don't try the mail again. Formlander stores the message and the mail in one transaction, and gives up after three tries within seconds. We take that transaction from it, and from dsforms the shelf for suspicious messages.

## 4. The form service, from our own template

`bun run new 5-tanstack-start-fullstack <folder> --blank`, then blocks. It becomes a project of its own, not a template, and what is missing on the way goes back into the templates.

**Built on 28 December 2026.** `bun run add forms`, then one line for each website in `features/forms/sites.ts`: its address, who gets the messages, the language, the days they stay. The block [says the rest](../shared/fullstack/blocks/forms/README.md), with the form to copy. Two things are different from the table below:

- **A client gets mails and no account.** Nobody has asked to look through old messages yet. When somebody does, `teams` and `lists` are the next step.
- **No forwarding.** The browser sends the form straight to the service, see [building blocks](building-blocks.md), step 5.

An alarm can go to an agent first: [section 8a there](building-blocks.md).

| Part | Where it comes from | Missing |
| --- | --- | --- |
| Accounts, lost password, two languages | Built in | |
| The studio sees everything | Block `staff` | |
| A client sees only its own messages | Block `teams` | |
| Search and export | Block `lists` | |
| Mail that is tried again | Block `jobs` | It tries for three days, or as many as the job says. Then the job stays with its last error, and `/api/jobs` answers 503 to whoever watches the site |
| Limits | Block `limits` | It counts per account. A form counts per visitor and per form |
| Server, HTTPS, daily backup | `deploy/` | A copy of the backup on another server |
| The site talks to it without CORS | `config.hosting.api` | `2-astro-vanilla` has no forwarding. The others know one address, so a site can't have forms and the agent service together |
| Address, table, spam, forgetting | | The new block `forms` |

**Rules for the block `forms`:**

1. **Store first, then say thanks, then send.** Message and mail job go into one transaction. "Thank you" is only shown after it.
2. **When it can't be stored, say so,** keep what the person typed, and show the email address and the phone number.
3. **It works without JavaScript,** as a plain `<form method="post">`. With JavaScript the page stays where it is.
4. **The mail comes from our domain,** with the visitor in `Reply-To`. Their address as sender would fail DMARC. Recipient and subject come from our settings and never from the form.
5. **Spam is put on a shelf, not thrown away.** A hidden field, the origin, a limit per visitor and per form. The visitor always gets the same answer. ALTCHA (MIT, on our own server, no cookies) comes when spam gets through, Turnstile is not the default because Cloudflare sees every visitor.
6. **An alarm when a mail hasn't left after 15 minutes,** over another way than mail.
7. **Messages are deleted** after a number of days that the client chooses. The studio works for the client here, so the contract has to cover it. This is not legal advice.

This replaces the sentence "we store no form data" in [the spec](architecture-final.md), if we build it. Without a store, one failed mail is a lost customer, and nobody finds out.

## 5. Images

- **Site images** stay as they are: originals under a key made from their content, AVIF and WebP made by the build. Missing is only the R2 driver of `pnpm media:push`.
- **One bucket per client.** R2 keys can be limited to a bucket, 100,000 buckets are included, and a client who leaves takes one bucket along (read).
- **Price:** $0.0185 per GB and month from 1 January 2027 for new accounts, 10 GB free, no fee for traffic (read). 20 sites with 2 GB each are about $0.56 a month.
- **UploadThing** adds a dashboard and typed routes on top of storage, for $10 to $25 a month. The block already signs uploads with 3 KB of code.
- **On your own server:** Garage, or Hetzner Object Storage for 6.49 € with 1 TB. MinIO's repository is archived and has open holes (read), so the block should stop naming it.

**Built on 31 December 2026:** the row comes before the upload, the store confirms size and type, a confirmed file gets a name that the browser can't write to, and the clock deletes what nobody finished, what was removed and what belonged to a deleted account.

What the block `uploads` still needs:

1. **A look at the file after it arrived.** The type in the request is only a claim, and the store repeats it. Read size, format and number of pixels, then write a new picture under a new key.
2. **Fixed sizes made once,** and no address that resizes on demand. `Bun.Image` turned a photo of 45 million pixels into WebP at 2,400, 1,200 and 400 pixels in 184, 60 and 21 ms, dropped the GPS data, and refused a 1 KB file that claims to be 30,000 × 30,000 pixels in 2 ms (measured, on a Mac). It writes no AVIF on Linux, and it accepted a JPEG that was cut off.
3. **On Vercel** the templates run on Node, where `Bun.Image` doesn't exist. Vercel offers Bun 1.4 as a beta (read). `sharp` works on both, so compare them before choosing.
4. **A decoder is a target.** imgproxy, imagor and the optimizer of Next.js all had serious holes this autumn (read). Run it apart from the keys of the database when strangers can upload.
5. **A test against a real R2.** The block signs the exact size. Amazon checks that, for R2 we found no proof.

## 6. Video

| | 20 sites, 60 minutes, 10,000 watched | 1,000 minutes, 200,000 watched |
| --- | --- | --- |
| Files on R2 | about $0 | about $1 |
| Bunny Stream | about $3 | $31 to $61 |
| Mux | about $0.20 | about $103 |
| Cloudflare Stream | $15 | $205 |

A month, calculated from the price lists with 4 Mbit/s. Fees of a plan and VAT come on top.

- **Loops and films up to about five minutes are MP4 files** in AV1 and H.264, with a poster and captions, in the `<video>` of the browser. No player: the one of Mux alone is about 325 KB.
- **Making them takes a command, not a server.** 20 seconds in 1080p took 10 seconds for H.264 and 13 for AV1 with `ffmpeg` on an M3 Pro (measured).
- **Climb to HLS** when viewers on phones wait. Chrome and Safari play it by themselves now, Firefox on a computer doesn't (read, Android only from a second source).
- **Videos of users go to Bunny Stream,** with signed addresses and the originals kept. `ffmpeg` had holes this year that run foreign code from a small file (read), so strangers' videos don't belong on our server.
- **R2 and not the proxy.** Cloudflare's terms don't allow video from your own server through its CDN without a paid service.

## 7. What speaks against it

A small service that carries every client's leads needs somebody who reads its alarms, updates it and tries the backup. Forminit costs $19 a month, less than an hour of work, so **money is not a reason to build this.** The reasons are one place for all clients, data in the EU under our control, and no lost message. If nobody will answer the alarms, buy Forminit and build only the block for full-stack apps.

## 8. Order of work

The form is the first block of [the building blocks](building-blocks.md), and its order of work covers steps 1 to 3 here.

1. ✔ The block `forms`, with mails that are tried for days: `bun run add forms`. It fits both full-stack templates, the chat and the agents.
2. ✔ Static sites send their forms to one app. Tried with a plain HTML page in Chrome.
3. The service on a server, with one site of ours on it for two weeks before a client's.
4. Block `uploads`: look, sizes, cleaning up.
5. R2 and video for `pnpm media:push`, and a real `<Video>` in `2-astro-vanilla`.

Steps 1, 2 and 4 need no account. Steps 3 and 5 need a mail service in the EU (Scaleway: 300 a month free, then 0.25 € per 1,000) and R2.

## Sources

[Forminit](https://forminit.com/pricing/), [Formspree](https://formspree.io/plans/), [Web3Forms](https://web3forms.com/pricing), [Basin](https://usebasin.com/pricing), [Formlander](https://github.com/karloscodes/formlander), [dsforms](https://github.com/barancezayirli/dsforms), [FormZero](https://github.com/BohdanPetryshyn/formzero), [Formbase](https://github.com/formbase-dev/formbase), [FormBee](https://github.com/FormBee/FormBee), [ALTCHA](https://github.com/altcha-org/altcha), [Turnstile and privacy](https://www.cloudflare.com/turnstile-privacy-policy/), [DMARC at Google](https://support.google.com/mail/answer/81126), [Scaleway](https://www.scaleway.com/en/pricing/managed-services/), [R2 prices](https://developers.cloudflare.com/r2/pricing/), [R2 and the EU](https://developers.cloudflare.com/r2/reference/data-location/), [R2 keys](https://developers.cloudflare.com/r2/api/tokens/), [UploadThing](https://uploadthing.com/pricing), [Hetzner](https://www.hetzner.com/storage/object-storage/), [MinIO](https://github.com/minio/minio), [Garage](https://garagehq.deuxfleurs.fr/documentation/reference-manual/s3-compatibility/), [Bun.Image](https://bun.com/docs/runtime/image), [Bun on Vercel](https://vercel.com/docs/functions/runtimes/bun), [Mux](https://www.mux.com/pricing), [Cloudflare Stream](https://developers.cloudflare.com/stream/pricing/), [Bunny Stream](https://bunny.net/pricing/stream/), [a hole in ffmpeg](https://jfrog.com/blog/pixelsmash-critical-ffmpeg-vulnerability-turns-media-files-into-weapons/), [Cloudflare's terms](https://www.cloudflare.com/service-specific-terms-application-services/), [Macro](https://macro.com/self-hosting).
