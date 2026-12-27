# A computer for an agent

27 December 2026. Can a hosted agent get a virtual computer of its own, quick enough to be of use? Marks: **measured** or **tried** here, **read** in code or documentation, **claimed** by its authors.

## What makes it slow

Not the mouse. A click takes milliseconds, a model takes seconds. Whoever shows a picture after each click pays one call of the model per click, and each later call carries all the pictures before it. Everything that calls itself fast does some of these (read):

| Idea | Who does it | With us |
| --- | --- | --- |
| Several steps in one call | OpenDive, FlashCUA, OpenAI's own tool | Up to 20, and it stops at the first one that doesn't work |
| Read what programs tell screen readers instead of a picture | cua-driver, agent-desktop, `agent-browser` | The normal way. A picture only on request, and a model that sees answers in words |
| Wait until the screen is still, not for a fixed time | cua-driver | The X server reports each change (XDamage) |
| Answer with what changed | agent-desktop | Yes, when that is much shorter |
| A small model that only does this | FlashCUA, about 100 ms for each turn on its own graphics card (claimed) | Any model, by `model:` in the folder of the agent |

## What we built

One Bun program in the box, `desk.ts`. It calls the libraries for the screen, the mouse and accessibility directly, so there is no Python, no Node and no VNC in there. The image is 1.92 GB, most of it Chromium and its fonts.

| Measured on an M3 Pro, in Docker | |
| --- | --- |
| Ready after the box is there | 0.1 to 0.2 s |
| A picture of the screen | 4 ms |
| Four steps with the new screen as the answer | 0.6 s |
| Open a page in the browser | 0.9 s |
| Scroll | 0.5 to 0.7 s, because the browser tells its words later than it shows its picture |
| From the task to the first question for a person, with a script as the model | 1.9 s |

**Numbers that stay.** An element keeps its number as long as it is there, also when the title of the page changes. So a model can use what it read two steps ago.

**Watching is a picture, not a remote desktop.** A page asks for the next picture and gets it when something has changed. Clicks go the other way over the same address as everything else. noVNC would be one more server in the box, and its "view only" is a wish of the browser, not a rule of the server (read).

**The person first.** Whoever clicks takes the computer. The agent waits until it is given back or nobody has touched it for a minute, and then gets the new screen.

## What the first complete run found

Each part had passed its tests. Together, three things were wrong, and all of them are mended:

- The program at the screen died after some minutes. A function that we had handed to a library was cleaned away, because nobody in our own code held it any more, and then the library called it.
- Whoever took over lost the computer at once. A picture that was asked for before said "nobody is at it".
- Letters that a person typed didn't arrive when they came through the input of a phone or an accent key.

## What the first real model found

Claude Sonnet 5.6 got one task on 27 December 2026: search for an article on Wikipedia, find two facts in it, write them into the text editor and save the file. It did that at the first try, in 54 seconds and for 4 cents. We checked the file and the screen ourselves. But it took detours, and they were our fault:

- **After scrolling, the page was gone from the list.** Wikipedia puts everything into a frame that is as tall as the window, and lets the rest flow out of it. Once that frame is above the screen, the browser calls it invisible, and we skipped it with all it holds: 216 visible things. So the model bought pictures to read plain text. Now we look into a frame whose contents reach the screen. Our own test page had no such frame.
- **A long paragraph ended after 400 letters,** and nothing said so. Now it is 2,000, with a mark.
- **It waited 20 seconds** for words that stood further down. Now that ends once nothing has moved for 8 seconds, and the answer says to scroll.

The same task again took 8 calls instead of 10, no picture, and 43 seconds. Two runs are no measurement, but both detours were gone.

## Looked at and left out

| What | Why |
| --- | --- |
| cua-driver, Cua's virtual machines | Good, MIT. Made to drive the computer you sit at, in the background, on three systems. In a box without a person we need a tenth of it |
| Anthropic's and OpenAI's own computer tools | Each works with one provider and wants pictures. Our tool is an ordinary one, so every model can use it |
| E2B Desktop, Vercel | Our image doesn't run there without work of its own. The call says so |
| Windows | Runs in a container with KVM and needs a licence. Behind the same few functions, once somebody needs it |
| macOS | Only on hardware from Apple |
| The user's own computer | A server shouldn't be able to move it. A local assistant can run this service at home, with the computer in Docker beside it |
