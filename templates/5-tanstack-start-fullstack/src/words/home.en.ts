// The front page, which explains the template. A project of your own replaces it.
export const home = {
  title: "Full-stack React with TanStack Start",
  description:
    "Accounts, a Postgres database and pages in one project. Book a machine, watch 50 people race for one day, then read the code that decides who gets it.",
  lead: "TanStack Start, accounts and a Postgres database, all in one project. The page you're reading came out of it a moment ago.",
  figures: {
    script: "of JavaScript, measured in your browser",
    wait: "until the server answered you",
    machines: "machines in the database",
    booked: "bookings from today on",
  },
  what: {
    heading: "What can it do?",
    text: "A print studio lends out its machines by the day. Have a look at what's free, make an account and book one. It all works for real, and you can cancel.",
  },
  race: {
    heading: "50 people want the same day",
    text: "Press the button and the server sends 50 bookings to the database at the same moment. It does that twice, with different code each time.",
    start: "Let them all click",
    again: "Run it again",
    waiting: "50 people are waiting.",
    got: "of 50 got the machine",
    took: (ms: number) => `, in ${ms} ms.`,
    checked: {
      title: "With a check in the code",
      text: "Is the day free? Then save the booking. It reads right, and it even passes a test with one person.",
    },
    keyed: {
      title: "With a key in the database",
      text: "Just save the booking, and the database turns down the second one. That's what the template does.",
    },
    live: (embedded: boolean) =>
      `This runs live on ${embedded ? "Postgres inside this server" : "Postgres"}, with the real tables. The test bookings are deleted right after.`,
  },
  why: {
    heading: "Why this one?",
    text: "We built the same print studio with Next.js too, and both pass the same booking tests. That one is a template as well, so you can take either.",
    table: "This app and Next.js",
    list: "The list of machines",
    ours: "This app",
    requests: "Requests to open it",
    measured:
      "Measured on 23 December 2026 on the English pages, with Next.js 16.5.3 and TanStack Start 1.170.1. Every file was compressed the same way.",
    wins: "Where Next.js wins",
    winsText:
      "It loads the pages behind the links you can see before you click, so your next click has less to wait for. That's where most of its extra requests come from. It also sends a booking and the updated page back in one answer, while this app asks for the update separately.",
    worth: (saved: string) => `If your team already knows Next.js, that can easily be worth ${saved}.`,
  },
  how: {
    heading: "How does it work?",
    text: "Follow one booking from the form to the database. This is the code that runs, read straight from the project.",
    rules: {
      title: "The rules, written once",
      text: "The form uses these rules to help you while you type it in. The server checks them all over again, because anyone can skip the form.",
    },
    call: {
      title: "One typed call",
      text: "The form calls this like any other function, and TypeScript knows what goes in and what comes out. You don't write an address or describe an API, and this code never reaches the browser.",
    },
    store: {
      title: "All or nothing",
      text: "Three days make one booking with three days in it. If even one of them is taken, nothing gets saved.",
    },
    key: {
      title: "The database decides",
      text: "A machine and a day together form the key, so each day can only be saved once. No code around it can break that.",
    },
  },
  grow: {
    heading: "How does it grow?",
    text: "One setting takes you from sample data to live data. The code stays the same in all four places.",
    table: "Where the data lives",
    where: "Where",
    database: "Database",
    set: "What you set",
    places: {
      computer: ["Your computer", "Postgres runs inside the dev server, with six sample machines"],
      tests: ["Tests", "The same Postgres, new and empty for every run"],
      preview: ["Preview", "A copy of the database that you throw away"],
      live: ["Live", "Your Postgres, whether that's Neon, Supabase, RDS or your own server"],
    },
    nothingToInstall: "Nothing to install or start",
    nothingToSet: "Nothing to set",
  },
  safe: {
    heading: "Is it safe?",
    text: "Each line here has a test that fails as soon as it stops being true.",
    test: "Test",
    cancel: "Nobody can cancel someone else's booking.",
    signOut: "Signing out works even against a stolen cookie.",
    guess: "Password guessing stops after five tries.",
    crossSite: "Another website can't change anything in your name.",
    scripts: "Your browser runs only the scripts this server sent.",
    errors: "You never see an internal error.",
  },
  use: {
    heading: "Is it right for you?",
    yes: "A good fit for",
    yesList: [
      "Bookings, orders, member areas and internal tools",
      "Data that several people change",
      "Public pages and a private part in one project",
    ],
    no: "Look elsewhere for",
    noList: [
      "A website that only shows content. Astro sends far less code",
      "A screen on top of an API you already have. The React app is simpler",
      "A team that knows Next.js well. The Next.js version of this template is for them",
    ],
    all: "See all the templates",
    index: "https://website-architecture-2027.vercel.app",
  },
};

export const footer =
  "The print studio is only sample content. Put your own words, data and design tokens in its place.";
