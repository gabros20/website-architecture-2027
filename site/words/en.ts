// Every word a reader can see or hear, in English. words/hu.ts has the same keys, and the type check holds them to it.
export const en = {
  meta: {
    title: "Web templates",
    description: "Ten ways to start, from a single HTML file to a server full of AI agents. Open each demo, see what it weighs, and take the smallest one that does the job.",
  },
  skip: "Skip to the content",
  brand: "Web templates",
  nav: { label: "Page", choose: "Choose", demos: "Demos", blocks: "Blocks", compare: "Compare" },
  theme: "Theme",
  hero: "Ten ways to start a website, an app or something with AI in it. Take the smallest one that does the job.",
  stair: "The ten templates",
  fit: {
    title: "How do the pieces fit?",
    intro: "The template is at the bottom. Blocks go on top of it, and each one brings the smaller blocks it stands on. The last part is yours, and that's what makes it your product. Pick an example to see what it's made of.",
    examples: "Examples",
    key: { template: "Template", added: "Blocks you add", along: "What they bring along", mine: "What you build" },
    recipes: {
      salon: {
        title: "A salon that takes bookings",
        text: "Clients pick a free time, and a link in the mail lets them move it or cancel. Your staff see the bookings once they sign in.",
        mine: ["Your services", "Your prices", "Your look"],
      },
      course: {
        title: "A course people pay for",
        text: "They pay once or every month, and the lessons open for those who paid.",
        mine: ["The lessons", "The player"],
      },
      teams: {
        title: "A SaaS for teams",
        text: "Teams share their work, you sell them a plan, and their own scripts can use your API.",
        mine: ["What your product does", "Your plans"],
      },
      desk: {
        title: "A help desk that has read the manual",
        text: "The chat answers from your documents. For everything else there's a contact page, and your staff read what comes in.",
        mine: ["Your documents", "Your tone of voice"],
      },
    },
  },
  choose: {
    title: "Which one do you need?",
    intro: "Switch on what you need today. Whatever you might need next year can wait. A website can move up to the next template, and an app gets new features as blocks. A chat isn't above a shop, by the way. It stands beside it.",
    noScript: "This chooser needs JavaScript, so it stays quiet without it. Each of the ten demos below says what it's for.",
    needs: {
      pages: "A few pages",
      packages: "npm packages or heavy 3D",
      content: "Many pages or languages",
      parts: "Parts that work like an app",
      login: "A login",
      data: "A database of its own",
      chat: "A chat with an AI",
      agent: "An AI that does things",
      service: "Agents on a server",
    },
    why: [
      "Nothing you've switched on needs more than one file.",
      "You get TypeScript, npm packages and shared parts on top of plain HTML, and no framework ever reaches the browser.",
      "It builds every page from your content, so page 200 only costs you a text file.",
      "Your pages stay static, and React loads only for the parts that need it.",
      "Everything happens behind the login, and the data comes from an API you already have.",
      "Pages, accounts and the database live in one project, so a single type error stops all three. There's a second version for teams that work with Next.js.",
      "People ask, a model answers from their own files and says where it read it. Accounts, saved conversations and spending limits are in there too.",
      "The assistant uses tools, asks you before anything goes out, and carries on after a crash. Everything the chat can do is in it as well.",
      "Agents work on a server of their own, and any site, terminal or app can hand them a task. They have no pages and no accounts, so many of them fit on one machine.",
    ],
    both: "Take both. One goes on your main address and the other gets its own, such as app.example.com. That way each one stays as small as it can.",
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
  /** The four branches of the staircase. */
  branches: {
    website: { title: "A website", text: "People come to read and look around. Each step sends the browser more code than the one before, so get off early." },
    app: { title: "An app", text: "People sign in and get something done. The two full-stack ones are the same app in two frameworks." },
    model: { title: "An app around a model", text: "The model is the reason people come. Accounts and spending limits are there from the start." },
    service: { title: "A service", text: "It has no pages of its own, so it goes beside any of the others." },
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
    "6-ai-chat": {
      name: "AI chat",
      line: "A chat that reads your files and keeps to your budget.",
      for: "a chat with a language model for people who sign in, such as a help desk, a tutor or an assistant that knows your documents.",
      show: "Drag a slider and watch what a long conversation costs. Then sign in and ask something. A script plays the model, so it's free.",
    },
    "7-ai-agents": {
      name: "AI agents",
      line: "An assistant that gets things done, and asks first.",
      for: "an assistant that looks things up, writes, sends, works on a schedule or changes code, alone or with helpers.",
      show: "Pull the plug on the server while the assistant is ordering paper, and see who orders twice.",
    },
    "8-agent-service": {
      name: "Agent service",
      line: "A small server for agents, without a website.",
      for: "agents that work while nobody is looking, for a website, a terminal, a desktop app or each other.",
      show: "Give twelve tasks to two servers, switch one of them off and watch the other one finish everything.",
    },
  },
  blocks: {
    title: "What can you add later?",
    /** {count} is how many there are, {pages} how many of them have pages. */
    intro: "{count} blocks fit into the full-stack apps, the AI chat and the assistant. One command puts a block in, with its tables and its tests. {pages} of them bring pages too. From then on the code is yours, and every block tells you where it stops and how to build on it.",
    groups: [
      {
        title: "People",
        list: {
          teams: "Several people share the same data, and the owner decides who gets in.",
          staff: "Your own people look up an account and suspend it when they have to.",
          profile: "Everybody changes their own name.",
          "second-step": "After the password, the login asks for six digits from an app.",
          keys: "A script or another service works in somebody's name.",
        },
      },
      {
        title: "Forms and files",
        list: {
          forms: "A contact page, and an inbox where your staff read what came in.",
          uploads: "Big files go straight from the browser to your file store.",
          agreed: "Who said yes, when, and to which words exactly.",
          lists: "Long lists that are still fast on the last page.",
        },
      },
      {
        title: "Bookings",
        list: {
          booking: "Visitors pick a free time, and you both get it by mail for your calendars.",
          holds: "Things only one person can have at a time, such as a room or a car.",
        },
      },
      {
        title: "Money",
        list: {
          selling: "Courses, plans and credits, paid through Stripe.",
          access: "Who may use what, for how long and how many times.",
        },
      },
      {
        title: "AI",
        list: {
          ai: "A model writes a text for your page, until the limit you set is reached.",
          agents: "Your pages hand work to the agents on your own server.",
        },
      },
      {
        title: "Messages and other programs",
        list: {
          notices: "A bell in the header says when something has happened.",
          smtp: "Mail through any provider, or through a server of your own.",
          webhooks: "Other services report what happened, and forged reports stay outside.",
          "public-api": "Addresses that your customers' programs can call.",
        },
      },
      {
        title: "Keeping it running",
        list: {
          jobs: "What can wait runs later, and tries again when it fails.",
          limits: "Nobody sends your form 500 times a minute.",
          faults: "You get a message about each new kind of error, and only one.",
          watch: "Every five minutes it checks that everything is as it should be.",
          mend: "When something got stuck for good, your staff decide whether to try it again.",
          history: "Months later you can still see who changed what.",
          ops: "At night an agent looks at the alarm, and tells you if it can't help.",
        },
      },
    ] as { title: string; list: Record<string, string> }[],
    note: "Some of them bring others along. A booking needs the rule that keeps a time free, for example, so that comes with it.",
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
      chat: "A chat window, React not counted",
    },
    note: "These are compressed JavaScript, except the first pair, which weighs the whole page. The demo pages also tell you where the other one wins.",
  },
  every: {
    title: "What's in every folder?",
    intro: "The ten templates are very different, but these things are the same in all of them. Learn one and you know your way around the rest.",
    list: [
      { code: "check", title: "Tests that say no", text: "A rule that matters has a check behind it, and the check fails when somebody breaks the rule. It all runs on your own computer." },
      { code: "AGENTS.md", title: "A guide for your coding agent", text: "It says where things go, what to leave alone and which command proves that a change works." },
      { code: "DESIGN.md", title: "One place for the look", text: "Colours, type and spacing are listed there. Change a value, run one command, and the whole project follows." },
      { code: "deploy/", title: "Your own server, or Vercel", text: "The settings for both are ready, security headers included. We also write down what we've really run, and what nobody has tried yet." },
      { code: "--english", title: "Two languages, or one", text: "Pages come in English and Hungarian, and each is written on its own. If English is enough, you can start without the Hungarian." },
      { code: "cp -R", title: "Nothing ties it to us", text: "A copy has its own packages and its own lockfile, and it needs nothing from here. Rename it, cut it up, throw half of it away." },
    ],
  },
  start: {
    title: "How do you start?",
    intro: "Four steps in a terminal, and the last one is only for apps. The third follows what you switched on further up.",
    clone: "Get the collection.",
    install: "Do this once. It brings the version of Bun we test with.",
    copy: "This copies the template into a new folder and makes it a git repository.",
    add: "Go into the new folder. If it's one of the four apps with a database, you can add blocks there.",
  },
  footer: "The print studio in the demos is made up. The measurements are ours. The templates are under the MIT license, so you can use them for anything, paid work too.",
};

export type Words = typeof en;
