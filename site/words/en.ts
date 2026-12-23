// Every word a reader can see or hear, in English. words/hu.ts has the same keys, and the type check holds them to it.
export const en = {
  meta: {
    title: "Web templates",
    description: "Seven ways to start, from a single HTML file to a full-stack app. Open each demo, see what it weighs, and take the smallest one that does the job.",
  },
  skip: "Skip to the content",
  brand: "Web templates",
  nav: { label: "Page", choose: "Choose", demos: "Demos", compare: "Compare" },
  theme: "Theme",
  hero: "Seven ways to start a website or an app. Take the smallest one that does the job.",
  stair: "The seven templates",
  choose: {
    title: "Which one do you need?",
    intro: "Switch on what you need today. Whatever you might need next year can wait, since every template has a way up to the next one.",
    noScript: "This chooser needs JavaScript, so it stays quiet without it. Each of the seven demos below says what it's for.",
    needs: {
      pages: "A few pages",
      packages: "npm packages or heavy 3D",
      content: "Many pages or languages",
      parts: "Parts that work like an app",
      login: "A login",
      data: "A database of its own",
    },
    why: [
      "Nothing you've switched on needs more than one file.",
      "You get TypeScript, npm packages and shared parts on top of plain HTML, and no framework ever reaches the browser.",
      "It builds every page from your content, so page 200 only costs you a text file.",
      "Your pages stay static, and React loads only for the parts that need it.",
      "Everything happens behind the login, and the data comes from an API you already have.",
      "Pages, accounts and the database live in one project, so a single type error stops all three. There's a second version for teams that work with Next.js.",
    ],
    both: "Take both. The website goes on your main address and the app gets its own, such as app.example.com. That way each one stays as small as it can.",
    and: " and ",
    open: "Open {name}",
  },
  demos: {
    title: "What can they do?",
    intro: "Every template explains itself on its own page. You can try it, read the code that's running and see what we compared it with.",
    for: "Pick it for",
    inDemo: "In the demo",
    button: "Open the demo",
    js: "of JavaScript",
    /** {date} is when the weights were measured. */
    note: "This is the JavaScript on the first page of each demo, compressed and measured in a browser on {date}. The single HTML file carries the words of both languages in its script. The Astro page draws a glass effect in WebGL. The React app carries its own sample server.",
  },
  templates: {
    "0-single-html": {
      name: "Single HTML file",
      line: "One file and no build, like a Claude Artifact.",
      for: "one page or a small tool that fits in a single file, such as a landing page, a calculator, a report or an artifact.",
      show: "Make an invitation, turn the card over, then print it or send it as a link.",
    },
    "1-vite-vanilla": {
      name: "Vite + vanilla TypeScript",
      line: "A few pages and no framework.",
      for: "a few pages written in HTML that need TypeScript, npm packages or WebGL.",
      show: "Plan a booklet, turn its pages and print the sheets in the right order.",
    },
    "2-astro-vanilla": {
      name: "Astro + vanilla JS",
      line: "For content sites with many pages and languages.",
      for: "websites with many pages in several languages, where agents edit the content.",
      show: "Push the shaders around, look at a chair in 3D, scroll through a pinned scene and watch a graph of every frame.",
    },
    "3-astro-react-islands": {
      name: "Astro + React islands",
      line: "A static site with a few React parts.",
      for: "a content site where a few parts behave like an app, say a configurator, a booking form or a small dashboard.",
      show: "Plan a print day. A meter shows you the moment React arrives.",
    },
    "4-react-spa": {
      name: "React app",
      line: "It runs in the browser, behind a login, on an API you already have.",
      for: "an app behind a login on an API that already exists, such as a dashboard, an admin or an internal tool.",
      show: "Take machines back at the desk. Then make the server fail and watch your click undo itself.",
    },
    "5-tanstack-start-fullstack": {
      name: "Full-stack TanStack",
      line: "TanStack Start with accounts and a Postgres database.",
      for: "public pages, accounts and your own data in one project, like a booking site, a member area or a SaaS.",
      show: "Make an account and book a machine. Then let 50 people race for the same day.",
    },
    "5-nextjs-fullstack": {
      name: "Full-stack Next.js",
      line: "The same app on Next.js, with the same database and tests.",
      for: "the same job as the TanStack version, when your team knows Next.js or your host is made for it.",
      show: "Book a machine, then read what you get for the extra JavaScript.",
    },
  },
  twice: {
    title: "What does more cost you?",
    intro: "We built the same thing twice, checked that both versions behave the same, and then weighed what your browser has to download.",
    pairs: {
      editor: "An invitation editor, the whole page",
      planner: "A booklet planner",
      read: "A page to read",
      plan: "A page with a planner",
      list: "A list from a database",
    },
    note: "These are compressed JavaScript, except the first pair, which weighs the whole page. The demo pages also tell you where the other one wins.",
  },
  start: {
    title: "How do you start?",
    intro: "One command copies a template into a new folder. From then on it stands on its own, and it comes with tests, hosting files and instructions for your coding agents.",
  },
  footer: "The print studio in the demos is made up. The measurements are ours.",
};

export type Words = typeof en;
