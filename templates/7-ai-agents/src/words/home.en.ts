import type { Event, Moment } from "../features/demo/recording.ts";

const moments: Record<Moment, string> = {
  never: "Not at all",
  price: "While it looks up the price",
  wait: "While it waits for your yes",
  order: "While it places the order",
};
const events: Record<Event, string> = {
  model: "Asks the model what comes next",
  price: "Looks up the price",
  asks: "Asks you whether to order",
  yes: "You say yes",
  order: "Orders 500 sheets",
  dies: "The server dies",
  goesOn: "Another server carries on",
  again: "Nothing moves until you try again",
  unknown: "Tells you it can't be sure about the order",
  done: "Finished",
};

// The front page, which explains the template. A project of your own replaces it.
export const home = {
  title: "AI agents that ask first and survive a crash",
  description:
    "An assistant that uses tools, works with your services and sends helpers. It asks before it changes anything outside, and carries on when a server dies.",
  name: "AI agents",
  lead: "An assistant that does things for you. It looks them up, writes, sends and builds, asks before anything leaves the house, and carries on when a server dies in the middle.",
  figures: {
    script: "of JavaScript, measured in your browser",
    wait: "until the server answered you",
    over: "until another server takes over from a dead one",
    step: "for each step, so that it can be found again",
  },
  what: {
    heading: "What can it do?",
    text: "Make an account and give it something to do. Here a script plays the model, because a paid one on a public page wouldn't stay cheap for long. It understands the sentences below. Tools, questions and helpers are real.",
    open: "Open the assistant",
    tries: [
      [
        "Send me an email about ink",
        "It writes the mail and stops. You see exactly what would go out, and you decide.",
      ],
      [
        "Ask the team what ink costs",
        "Two helpers look at the same time. You can open each of them and watch it work.",
      ],
      [
        "Remember that I write with green ink",
        "Every later conversation knows it. One page shows all it knows about you.",
      ],
      ["Make a chart", "You get a chart with its numbers, all its versions and a download."],
    ],
  },
  plug: {
    heading: "What if the server dies?",
    text: "An agent works for minutes, or for days while it waits for your answer. Servers restart in that time. Two programs get the same job. They order paper if it costs less than 40 euros. Pick a moment and pull the plug.",
    when: "The server dies",
    moments,
    events,
    ours: "This template",
    loop: "A loop inside the request",
    orders: "Orders",
    calls: "Calls of the model",
    note: "Recorded from the engine of this template and from streamText of the AI SDK 7.1.16, with its own way to ask a person. A test plays all of it again and fails if this page shows anything else.",
  },
  why: {
    heading: "Why this one?",
    text: "Most agents are a loop inside a web request. That's fine for ten seconds. This one writes every step into the Postgres you already have, before the next one begins.",
    table: "This template and a loop inside the request",
    list: "The agent",
    crash: "Orders after a crash while ordering",
    step: "Extra time for a step",
    waits: "Waits for a yes",
    ours: "This template",
    theirs: "A loop",
    days: "7 days, on any device",
    store: "as long as your app keeps the messages",
    measured: (when: string, queries: number) =>
      `Measured on ${when} with Postgres 17 on the same computer. A step makes ${queries} short queries, so a database that is 1 ms away adds about ${queries} ms. A model usually thinks for seconds.`,
    wins: "Where others win",
    winsText:
      "If more than an assistant has to survive, such as a payment that passes through five systems, take Temporal or the Workflow SDK. They make any function durable and show it in a dashboard. This engine knows only the steps of an assistant. In return it needs nothing but your database.",
    worth:
      "And if an answer takes one request and changes nothing outside, a loop is enough. The AI chat template has one.",
  },
  how: {
    heading: "How does it work?",
    text: "One step at a time, and each one is on paper before it happens. This is the code that runs, read straight from the project.",
    perform: {
      title: "First written down, then done",
      text: "The database hears that a tool is about to run, then the tool runs, then its result is saved. After a crash the next server sees what may have happened.",
    },
    prepare: {
      title: "What only reads may run again",
      text: "A price can be looked up twice. An order can't be placed twice, so the assistant is told that it's uncertain, and tells you.",
    },
    tool: {
      title: "Every tool says what it risks",
      text: "This one sends you a mail. “confirm” means that a person has to say yes to exactly this mail. A tool that says nothing about its risk has to ask as well.",
    },
    policy: {
      title: "Rules decide, not the model",
      text: "Words of strangers, private data and a way out. A conversation gets two of the three. With all of them a person decides, so a sentence hidden in a web page can't carry your files away.",
    },
  },
  grow: {
    heading: "How does it grow?",
    text: "It starts with a script and a database inside the dev server. Everything else is a setting, and what you don't set isn't there.",
    table: "What you can switch on",
    can: "What it gets",
    how: "How",
    set: "What you set",
    parts: {
      model: ["A real model", "Claude, GPT, anything on OpenRouter, or one on your own server"],
      services: ["The services people use", "Each person connects their own over MCP and decides for every tool"],
      sandbox: ["A place to run code", "Vercel Sandbox, or your own server with gVisor. No network, no secrets"],
      github: ["Pull requests", "It changes code, your check has to pass, and a person merges"],
      apps: [
        "Other programs that ask it",
        "Claude, ChatGPT or an editor over MCP, agents over A2A, chat windows over AG-UI",
      ],
    },
    nothing: "Nothing",
    more: "It runs on Vercel, or on one server of your own with Docker. The clock that finds abandoned work is part of it.",
  },
  safe: {
    heading: "Is it safe?",
    text: "Nobody can train a model to never fall for a trick. So these promises hold without its help, and each has a test that fails as soon as it stops being true.",
    test: "Test",
    poison: "A web page that gives it secret orders gets none of your files.",
    yes: "Your yes counts for exactly what you saw, and once.",
    rights: "A helper may never do more than the assistant that sent it.",
    changed: "When a connected service changes a tool, that tool goes off until you've looked.",
    frame: "A page that it builds can't read your account or call home.",
    budget: "All helpers together can't spend more than you allowed.",
  },
  use: {
    heading: "Is it right for you?",
    yes: "A good fit for",
    yesList: [
      "An assistant that works for one person, with their services and their files",
      "Work that takes its time, such as research, reports and reminders",
      "Changes to code that a person still reads before they go live",
    ],
    no: "Look elsewhere for",
    noList: [
      "A chat that only answers. The AI chat template does that with half the parts",
      "A process whose steps are always the same. Plain code is cheaper and never improvises",
      "Decisions that nobody looks at, such as who gets a loan",
    ],
    all: "See all the templates",
    index: "https://website-architecture-2027.vercel.app",
  },
};

export const footer = "This page explains the template. Put your own words and design tokens in its place.";
