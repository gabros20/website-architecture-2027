# AI in a project that already exists

How a website, an app or a full-stack project gets a chat or agents later, without starting over. Written 24 December 2026, and built the same day. `measured` means we ran it here, `read` means official docs, `opinion` is a judgement.

## 1. The answer

**Put an [agent service](../templates/8-agent-service/README.md) next to it, and a small door in front.** The project keeps its stack, its hosting and its login. It gains one button.

```text
browser ── your site or app        as before
        └─ /api/ai/…               the door: who is asking, which agent, how much money
             └─ 8-agent-service    the work, its own Postgres, the key
```

The door is one file without dependencies, `src/front.ts`: a request goes in, a response comes out. It runs in two places, and it is the same file in both.

| You have | Where the door is | Who is asking | What you add |
| --- | --- | --- | --- |
| `0-single-html`, `1-vite-vanilla`, `2-astro-vanilla`, `3-astro-react-islands` | in the service | a visitor, by a random number in a cookie | `config.hosting.api` with the address of the service, a button, three lines of script |
| `5-tanstack-start-fullstack`, `5-nextjs-fullstack` | in a route of the app | the account that is already there | the recipe `agents`: one file, one route, one button |
| `4-react-spa` | in the API behind the app | whoever your API knows | the same file in your API |
| Another stack, with a server in JavaScript | in a route | your own login | the same file |
| Another language, a phone app | your server speaks HTTP to the service | your own login | the header `For:` and the addresses |

People who should live in the chat, with saved conversations, files and settings, are a different product. For that, start with `6-ai-chat` or `7-ai-agents`.

## 2. The AI ladder

Start on the lowest step that does the job, and climb when a named need forces it.

| Step | The need | Take |
| --- | --- | --- |
| No AI | Visitors look for a page | Search, better navigation, a page of common questions |
| One answer | A button that shortens, translates or fills in something | The recipe `ai` in a full-stack project. No conversation is saved |
| Questions | People ask in their own words, and the answers are on your pages | The service with the agent `guide`, and the door |
| Work | It has to do something, look things up in your data, or take longer than a request | The same service. The agent gets a tool that calls your API as this person |
| A product | The conversation is the product: accounts, files, memory, voice | `6-ai-chat`, then `7-ai-agents` |

The step of the AI and the step of the site are two different questions. A single HTML file can have an agent behind it.

## 3. A website without a server

In the service, one setting: `SITE_URL=https://your-site.example`. That opens the door for the visitors of this site and gives the agent `guide` the site to read.

In the site, the address of the service in `config.hosting.api`, and this:

```html
<button type="button" data-chat data-away="Nobody answers right now">Ask us</button>
<script>
  document.querySelector("[data-chat]").onclick = ({ currentTarget: button }) =>
    import("/api/ai/chat.js").then((chat) => chat.open(), () => (button.textContent = button.dataset.away));
</script>
```

- **Nothing loads before the click.** Then it is one file of 5 KB (measured), without a framework. It takes the colours and the type of the site, in English or Hungarian by the language of the page.
- **The site doesn't depend on it.** While the service is away, the button says so and every page works.
- **No CORS, no key in the browser, no change to the security policy.** The browser only ever sees the site.
- **Nobody has to teach it the site.** `guide` lists the pages from `llms.txt`, or the sitemap, or the links of the first page, and opens the ones it needs. A page you published a minute ago can be in the answer. No index, no crawler, nothing to keep up to date.
- **It says that it is an AI.** The EU requires that since 2 August 2026 (read).
- **A visitor is a random number in a cookie,** made with the first question and not with a page view. After 30 quiet days the service deletes the number and everything asked with it. There is a button that does it at once.

## 4. What a stranger can do

| Attack | What stops it | Proof |
| --- | --- | --- |
| Choose another agent, more money, or an address that isn't for visitors | The door makes each request new, from an id and a text. Everything else in it is an error | test |
| Read the questions of somebody else | The service filters by the number in the cookie. A wrong one finds nothing, not even that something exists | test |
| Sit down at a computer where somebody else asked before | The window shows the conversation only after the service has recognised the person. Otherwise it forgets it | test in a browser |
| Use the chat from another site | The door refuses requests that don't come from the site itself, also from browsers that don't say where they come from | test |
| Make an answer run something | The window builds elements from text. Markup stays text, a link leads to the web, a mail or a phone | test in a browser |
| Send the agent to another site | `read_site` opens addresses of `SITE_URL` and nothing else, also when a page forwards | test |
| Burn the money | A conversation may cost 25 cents, a person a quarter of the day's money, all visitors together `SITE_DOLLARS`, 2 dollars unless you say otherwise | test |

**What this doesn't stop:** somebody who throws their cookie away after each question can use up the money of the day, and then nobody gets an answer until tomorrow. It costs you those two dollars and no more. Limiting by address belongs to the host of the site, which is the only one that knows the real address: behind two proxies all visitors look like one person.

## 5. Tried

- The whole way in a real browser: a page that forwards, the button, a question, the page the agent reads, the next page of the site, deleting. `tests/visitors.test.ts` does it with every release.
- `5-tanstack-start-fullstack` and `5-nextjs-fullstack`, each as a fresh project with the recipe, built for production: a signed-in person asks and gets the answer, a second person gets 404, somebody without a login 401, and the security policy has nothing to say (24 December 2026, Chrome, desktop and phone).

## 6. The design under attack

Our first plan was larger: addresses for the chat of `6-ai-chat`, visitors as rows in its login, a signed note from your API, a crawler that learns the site, a mode without pages, two sizes of screens, and a command that merges one template into another. The service made most of it unnecessary on the day it was finished.

| Question | What came out |
| --- | --- |
| **Is the chat template not the right thing behind a site?** | It carries accounts, files and React for a visitor who has one question. The service has more lines by now, 13,400 instead of 9,200, but most of them sleep until a setting wakes them, and it takes half the memory of the assistant |
| **Two copies of the door will drift** | A check compares the recipe with the file in the service, letter by letter |
| **The model reads the site again for every question** | Yes, one list and one or two pages, a few thousand tokens. An index would be cheaper for each question and would be out of date. For a site with thousands of pages the list no longer fits: give `guide` a search tool then |
| **An iframe, or a widget from another address** | Its own scrolling and focus, a cookie that Safari blocks, and a hole in the security policy. Right for a widget on *other people's* sites, which is another product |
| **Merge the chat into an app that has its own accounts** | Tried on paper: 127 files added, 10 places with conflicts. Whoever needs the whole chat starts from it. Everybody else needs the door |

## 7. Not proven yet

- A real model that stays with the content of the site while visitors try to lead it away.
- Whether an answer streams through a rewrite between two Vercel projects without being held back. The window asks again when it breaks off, so the worst case is an answer that arrives in one piece. Netlify cuts a forwarded answer after 26 seconds, and Cloudflare's static hosting needs a small Worker to forward at all (read).
- The door in an API that isn't written in JavaScript: the header `For:` is all it takes, but nobody has tried it.
