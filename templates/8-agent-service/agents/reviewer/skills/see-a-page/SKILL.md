---
name: see-a-page
description: Opens a page of the project in a real browser, uses it and looks at it. Use it when the change shows on a page and the task says how it should look or behave.
---

`command -v agent-browser` says whether there is a browser in this sandbox. Without one, judge by the code.

1. Get the project ready with the command from its README, with `network`. Start it in the background with its output in a file, or the command never ends: `bun run dev > /tmp/server.log 2>&1 &`. Then wait for it: `curl -s --retry 20 --retry-connrefused --retry-delay 1 -o /dev/null http://localhost:3000`. It has no internet, so what a page loads from elsewhere stays empty.
2. Do with it what the task promises, and what a person does wrong: an empty form, a very long name, twice the same button.

   ```bash
   agent-browser open http://localhost:3000/prices
   agent-browser snapshot -i     # what can be used, each with a number
   agent-browser click @e3 --observe
   agent-browser errors; agent-browser network requests --status 400-599
   ```

3. Look at it on a phone and on a wide window. Then ask `look_at` about what the task says:

   ```bash
   mkdir -p .shots && agent-browser set viewport 390 844 && agent-browser screenshot .shots/phone.png
   ```

Say in your remarks what you did and what you saw, so somebody else can do the same. What only looks different from how you would do it is no remark.
