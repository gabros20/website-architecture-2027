// The front page, which explains the template. A project of your own replaces it.
export const home = {
  title: "AI chat with accounts, sources and limits",
  description:
    "A chat with a language model on your own accounts and database. It answers from your files, shows where it found something, and stops at the limit you set.",
  name: "AI chat",
  lead: "A chat with a language model, on your own accounts and your own database. It answers from your files, shows where it found something, and stops before it gets expensive.",
  figures: {
    script: "of JavaScript, measured in your browser",
    wait: "until the server answered you",
    again: "of the price for words that Claude has just read",
    kinds: "kinds of files it can read",
  },
  what: {
    heading: "What can it do?",
    text: "Make an account and ask something. All of it is real except the model. Here a script answers, because a paid model on a public page wouldn't stay cheap for long. Put in your own key and a real one takes over.",
    open: "Open the chat",
    tries: [
      [
        "Reload in the middle of an answer",
        "It goes on where it was, on another device too. The server finishes an answer even when nobody is watching.",
      ],
      [
        "Add a PDF and ask about it",
        "Each number in the answer leads to the passage it came from. A number that the model made up stays plain text.",
      ],
      [
        "Tell it what was wrong",
        "Your correction becomes a test. Change the instructions later, and one command asks those questions again.",
      ],
      ["Look at your usage", "You see what every day has cost and how much of your limit is left."],
    ],
  },
  plan: {
    heading: "What does a long conversation cost?",
    text: "For every question the model reads the whole conversation again. Providers charge only a fraction for a beginning they've just read, but not a single character of it may change. The current time in the instructions is enough to lose the discount.",
    model: "Model",
    questions: "Questions in the conversation",
    files: "It searches your files for every question",
    same: "The beginning stays the same",
    ours: "That's how the template does it",
    changes: "The beginning changes",
    saved: (percent: string) => `The template saves you ${percent} here.`,
    nothing: "With a single question there's nothing to save yet. It pays from the second one on.",
    note: (tokens: Record<"start" | "question" | "found" | "answer", string>) =>
      `Prices of 24 December 2026. We count ${tokens.start} tokens for the instructions, ${tokens.question} for a question, ${tokens.found} for what a search finds and ${tokens.answer} for an answer. Thinking comes on top, and the discount needs a question at least every five minutes.`,
  },
  why: {
    heading: "Why this one?",
    text: "The usual way is the AI SDK's own React hook with a Markdown package. We built the same chat window with those as well. In a real browser both show the same answer.",
    table: "This chat window and the one with useChat",
    list: "The chat window",
    ours: "This template",
    theirs: "useChat",
    code: "Code, without React",
    resume: "To go on after a reload",
    postgres: "Postgres, already there",
    redis: "a Redis server",
    measured:
      "Measured on 24 December 2026 with AI SDK 7.1.16 and react-markdown 10.1.0. Both were compressed the same way. The part about Redis is from the AI SDK's documentation.",
    wins: "Where useChat wins",
    winsText:
      "It knows far more kinds of content, such as typed data and components that the model picks. It also exists for Vue, Svelte and Angular. On the server we use the AI SDK too, because nothing else speaks to so many models.",
    worth: (saved: string) => `If your chat has to show more than text, sources and steps, ${saved} is a fair price.`,
  },
  how: {
    heading: "How does it work?",
    text: "Follow one question to its answer. This is the code that runs, read straight from the project.",
    request: {
      title: "The same request, down to the last byte",
      text: "Everything the model reads comes from the database, always in the same order. Your next question only adds to the end, so the provider recognises the beginning and charges less for it.",
    },
    money: {
      title: "Money goes aside first",
      text: "Before each call we put aside the most it can cost. If that doesn't fit into your limit, the model isn't asked. Afterwards the answer and its real price are saved together.",
    },
    tool: {
      title: "The model asks, we search",
      text: "The model can only say that it wants to search. This code does it, and only in the files of the person who asked. You add a tool of your own the same way.",
    },
    page: {
      title: "The page listens",
      text: "Words arrive as they're written. If the connection breaks, the page asks for the same answer again and gets it from the beginning.",
    },
  },
  grow: {
    heading: "How does it grow?",
    text: "The model is a setting. You start without a key, connect a provider when you're ready, or keep everything on a server of your own.",
    table: "Who answers",
    where: "Where",
    who: "Who answers",
    set: "What you set",
    places: {
      computer: ["Your computer", "A script, with a database inside the dev server"],
      live: ["Live", "Claude, GPT, or anything on OpenRouter"],
      own: ["Your own model", "Ollama, vLLM or LM Studio. No word leaves your server"],
    },
    nothing: "Nothing",
    more: "Should it do things and not only talk? The next step has tools, other services and a yes before anything leaves the house.",
  },
  safe: {
    heading: "Is it safe?",
    text: "Each line here has a test that fails as soon as it stops being true.",
    test: "Test",
    others: "Nobody can read or continue someone else's conversation.",
    files: "Nobody finds a passage in someone else's file.",
    script: "Whatever a model writes, it can't run in your browser or load a picture from a stranger.",
    links: "Nobody can use a link to look into your own network.",
    limit: "Fifty questions at the same moment can't get past a limit.",
    down: "When a provider is down, you pay nothing for it.",
  },
  use: {
    heading: "Is it right for you?",
    yes: "A good fit for",
    yesList: [
      "An assistant for your customers or your team",
      "Answers from your own documents, with their sources",
      "Products where every person has a budget",
    ],
    no: "Look elsewhere for",
    noList: [
      "One question with one answer inside another product. The full-stack template has a recipe for that",
      "An assistant that sends mails, works overnight or changes things elsewhere. That's the AI agents template",
      "People talking to each other. This one is built around a model",
    ],
    all: "See all the templates",
    index: "https://website-architecture-2027.vercel.app",
  },
};

export const footer = "This page explains the template. Put your own words and design tokens in its place.";
