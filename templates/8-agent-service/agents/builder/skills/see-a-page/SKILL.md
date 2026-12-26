---
name: see-a-page
description: Opens a page of the project in a real browser, uses it and looks at it. Use it whenever your change shows on a page, before you say that you are done.
---

`command -v agent-browser` says whether there is a browser in this sandbox. Without one, say at the end that nobody has seen the page.

1. Start the project the way it says itself, in the background and with its output in a file, or the command never ends: `bun run dev > /tmp/server.log 2>&1 &`. Then wait for it: `curl -s --retry 20 --retry-connrefused --retry-delay 1 -o /dev/null http://localhost:3000`. It has no internet. What a page loads from elsewhere stays empty, and that is no mistake of yours.
2. Open the page and read it. Every command prints words, so this is cheap:

   ```bash
   agent-browser open http://localhost:3000/prices
   agent-browser snapshot -i     # what can be used, each with a number
   agent-browser click @e3 --observe
   agent-browser fill @e5 "Ada"
   agent-browser errors; agent-browser console; agent-browser network requests --status 400-599
   ```

   The numbers are old after a new page: take another snapshot. Do what a person would do with your change, also the wrong things: an empty form, a very long name, Enter instead of the button.
3. Look at it, once it works. On a phone and on a wide window, and in the dark when the project has that:

   ```bash
   mkdir -p .shots
   agent-browser set viewport 390 844 && agent-browser screenshot .shots/phone.png
   agent-browser set viewport 1280 800 && agent-browser screenshot .shots/wide.png
   ```

   git leaves `.shots` out, so nothing in there gets into the project.

   Then `look_at` with a question that names what should be there. Whoever looks sees only the picture. Things you can measure, measure instead: `agent-browser eval "document.documentElement.scrollWidth > innerWidth"` says whether something sticks out at the side.
4. Mend what is wrong, and look again. A mistake in the console counts, unless it was there before your change.
5. `agent-browser close`, and end the server.

If the project has tests for its pages, your change needs one too. They find the browser as Chrome (`channel: "chrome"` in Playwright).
