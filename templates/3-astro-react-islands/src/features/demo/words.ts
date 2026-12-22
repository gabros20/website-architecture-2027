// The words of the page that explains the template, in both languages. Delete this folder together with the page.

export const en = {
  title: "Astro + React islands",
  description: "A static site with a few React parts. See how much JavaScript each page loads and when React arrives.",
  lead: "A static site with a few React parts, so your visitors only download React where you actually use it.",
  can: "What can it do?",
  canText:
    "A print studio lends out its machines here. The photos and the words are plain HTML, while the buttons and the plan are React. Keep an eye on the number below when you reach them.",
  mark: "Show me which parts are React",
  meter: {
    label: "JavaScript so far",
    waiting: "React isn’t here yet. Scroll to the planner.",
    arrived: "React arrived {ms} ms after you saw the planner. {awake} of {total} parts run it.",
  },
  why: "Why this one?",
  whyText:
    "We built two of these pages again in Next.js, with the same words and styles, and copied the React files over without changing them.",
  perPage: "JavaScript per page",
  column: "JavaScript for",
  pages: ["A page to read", "The planner"],
  measured:
    "Measured on 23 December 2026 in Chrome, compressed, after scrolling to the end. Astro 7.5 and Next.js 16.5, both exported as static files. The meter above shows a little more, because a server compresses quickly rather than tightly.",
  wins: "Where Next.js wins",
  winsText:
    "Next.js already has what the next page needs, so a click changes the page without a full load, and state in the layout stays alive. Here every link opens a fresh page.",
  winsVerdict:
    "If most of your pages are interactive, that’s worth the JavaScript. If people mostly come to read, it isn’t.",
  how: "How does it work?",
  howText:
    "Follow one machine from the list into your plan. The code below is the code that runs, read straight from the project.",
  steps: [
    {
      title: "Describe the content",
      text: "The machines are a list in a file, and the schema says what each one needs. Leave out a price and the build stops, so a visitor never sees the gap.",
    },
    {
      title: "Write the page in Astro",
      text: "Photo, name and text turn into HTML when you build. One line is a React part, and client:visible tells Astro to load it once it scrolls into view.",
    },
    {
      title: "Use React for what changes",
      text: "It is an ordinary React component. It is in the HTML from the start too, so you see the button before React has arrived.",
    },
    {
      title: "Let the parts share",
      text: "The buttons and the summary are separate React parts. Both read the same small file, which also keeps your plan after a reload.",
    },
  ],
  grow: "What if you outgrow it?",
  growText:
    "Start with sample data and plug in the real sources later. The pages and the React parts stay as they are.",
  sampleToLive: "From sample data to live data",
  columns: ["What", "Sample data", "Live data", "What you change"],
  places: [
    ["The machines", "A JSON file in the project", "Your CMS", "The loader in content.config.ts"],
    ["The reservation form", "Sends nothing, and says so", "Your backend", "PUBLIC_RESERVATIONS_URL"],
  ],
  signIn: "When people have to sign in",
  signInText:
    "Move to the React app or to Full-stack React, and take the React parts with you. Ours ran in Next.js without a change, so they don’t depend on Astro.",
  noReact: "When no React part is left",
  noReactText: "Go one step down to Astro + vanilla JS. Your pages stay, and nobody downloads React any more.",
  safe: "Is it safe?",
  safeText:
    "There’s no server and no database here, so there isn’t much to attack. That leaves the browser and the form, and every line below has a test.",
  proofs: [
    "A page you only read gets no React at all.",
    "The browser runs only this site’s own scripts.",
    "Your plan is still there after a reload.",
    "The form checks what you typed before it sends anything.",
    "If the backend is down, the form tells you and keeps what you wrote.",
    "A wrong address gets you a page that helps.",
  ],
  test: "Test",
  use: "Is it right for you?",
  yes: "A good fit for",
  yesList: [
    "A catalogue with a planner or a configurator",
    "A company site with a booking form",
    "Documentation with examples that run",
    "A site that should reuse React parts you already have",
  ],
  no: "Look elsewhere for",
  noList: [
    "A site where only a menu and a slider move. Astro + vanilla JS sends no React",
    "An app behind a login, which the React app fits better",
    "Data of your own that visitors change. Full-stack React brings the database",
  ],
  all: "See all six templates",
  allAt: "https://website-architecture-2027.vercel.app",
};

export const hu: typeof en = {
  title: "Astro + React-szigetek",
  description:
    "Statikus oldal néhány React-szigettel. Megnézheted, mennyi JavaScriptet tölt le egy-egy oldal, és mikor érkezik meg a React.",
  lead: "Statikus oldal néhány React-darabbal. A látogató csak ott tölti le a Reactet, ahol tényleg használod.",
  can: "Mit tud?",
  canText:
    "Itt egy nyomdaműhely adja kölcsön a gépeit. A fotók és a szövegek sima HTML-ben vannak, a gombok és a terv viszont React. Amikor odaérsz hozzájuk, figyeld a lenti számot.",
  mark: "Mutasd, melyik rész React",
  meter: {
    label: "Eddig letöltött JavaScript",
    waiting: "A React még nincs itt. Görgess le a tervezőhöz.",
    arrived:
      "A React {ms} ms-mal azután érkezett meg, hogy megláttad a tervezőt. {total} darabból {awake} már fut vele.",
  },
  why: "Miért pont ez?",
  whyText:
    "Két ilyen oldalt Next.js-szel is megépítettünk, ugyanazokkal a szövegekkel és stílusokkal. A React-fájlokat változtatás nélkül másoltuk át.",
  perPage: "JavaScript oldalanként",
  column: "JavaScript ehhez",
  pages: ["Olvasnivaló oldal", "A tervező"],
  measured:
    "2026. december 23-i mérés Chrome-ban, tömörítve, az oldal aljáig görgetve. Astro 7.5 és Next.js 16.5, mindkettő statikus fájlokba exportálva. A fenti mérő kicsit többet mutat, mert a szerver gyorsan tömörít, nem a lehető legkisebbre.",
  wins: "Amiben a Next.js jobb",
  winsText:
    "A Next.js előre letölti, ami a következő oldalhoz kell, így kattintáskor nem töltődik újra minden, és a layoutban tartott állapot is megmarad. Itt minden link új oldalt nyit.",
  winsVerdict: "Ha a legtöbb oldalad interaktív, megéri ez a sok JavaScript. Ha inkább csak olvassák őket, akkor nem.",
  how: "Hogyan működik?",
  howText:
    "Kövesd végig egy gép útját a listától a tervedig. Lent azt a kódot látod, ami tényleg fut, egyenesen a projektből beolvasva.",
  steps: [
    {
      title: "Írd le a tartalmat",
      text: "A gépek egy fájlban sorakoznak, a séma pedig megmondja, mi kell mindegyikhez. Ha lemarad egy ár, leáll a build, így a hiány sosem jut el a látogatóig.",
    },
    {
      title: "Írd meg az oldalt Astróban",
      text: "A fotóból, a névből és a leírásból már a build alatt HTML lesz. Egyetlen sor React, és a client:visible szól az Astrónak, hogy csak akkor töltse be, amikor a képernyőre ér.",
    },
    {
      title: "Ami változik, az legyen React",
      text: "Teljesen átlagos React-komponens. Az elejétől benne van a HTML-ben is, ezért a gombot már azelőtt látod, hogy a React megérkezne.",
    },
    {
      title: "Kösd össze a darabokat",
      text: "A gombok és az összesítő külön React-darabok. Mindkettő ugyanazt a kis fájlt olvassa, és ez őrzi meg a tervedet újratöltés után is.",
    },
  ],
  grow: "És ha kinövöd?",
  growText:
    "Kezdd mintaadattal, az éles forrásokat ráérsz később bekötni. Az oldalakhoz és a React-darabokhoz nem kell hozzányúlnod.",
  sampleToLive: "Mintaadattól az éles adatig",
  columns: ["Mi", "Mintaadat", "Éles adat", "Mit írsz át"],
  places: [
    ["A gépek", "JSON-fájl a projektben", "A CMS-ed", "A loader a content.config.ts-ben"],
    ["A foglalási űrlap", "Semmit sem küld el, és ezt meg is mondja", "A backended", "PUBLIC_RESERVATIONS_URL"],
  ],
  signIn: "Ha be kell jelentkezni",
  signInText:
    "Válts a React-alkalmazásra vagy a Full-stack Reactre, a React-darabokat pedig vidd magaddal. A mieink Next.js alatt is változtatás nélkül futottak, tehát nem kötődnek az Astróhoz.",
  noReact: "Ha elfogynak a React-darabok",
  noReactText:
    "Lépj egy fokkal lejjebb, az Astro + vanilla JS sablonra. Az oldalaid megmaradnak, Reactet pedig többé senki sem tölt le.",
  safe: "Mennyire biztonságos?",
  safeText:
    "Nincs se szerver, se adatbázis, úgyhogy nem sok mindent lehet támadni. Marad a böngésző és az űrlap, és az alábbi állítások mindegyikéhez tartozik teszt.",
  proofs: [
    "Amelyik oldalt csak olvasni kell, az egyáltalán nem kap Reactet.",
    "A böngésző csak az oldal saját szkriptjeit futtatja le.",
    "A terved újratöltés után is megvan.",
    "Az űrlap ellenőrzi, amit beírtál, mielőtt bármit elküldene.",
    "Ha nem érhető el a backend, az űrlap szól, és megtartja, amit beírtál.",
    "Ha elírod a címet, olyan oldalt kapsz, ami segít.",
  ],
  test: "Teszt",
  use: "Neked való?",
  yes: "Jó választás",
  yesList: [
    "Katalógushoz tervezővel vagy konfigurátorral",
    "Céges oldalhoz foglalási űrlappal",
    "Dokumentációhoz futtatható példákkal",
    "Oldalhoz, ahol a meglévő React-darabjaidat használnád újra",
  ],
  no: "Keress mást",
  noList: [
    "Ha csak egy menü és egy karusszel mozog. Az Astro + vanilla JS egyáltalán nem küld Reactet",
    "Bejelentkezés mögötti alkalmazáshoz, arra a React-alkalmazás jobb",
    "Ha a saját adataidat a látogatók módosítják. A Full-stack React adatbázist is hoz",
  ],
  all: "Mind a hat sablon",
  allAt: "https://website-architecture-2027.vercel.app/hu/",
};
