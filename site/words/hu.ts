// A magyar szövegek. Ugyanazok a kulcsok, mint az en.ts-ben, de külön megírva, nem lefordítva.
import type { Words } from "./en.ts";

export const hu: Words = {
  meta: {
    title: "Websablonok",
    description: "Hét kiindulópont, egyetlen HTML-fájltól a full-stack alkalmazásig. Nézd meg a demókat, hogy melyik mennyit nyom, és vidd a legkisebbet, ami elég.",
  },
  skip: "Ugrás a tartalomhoz",
  brand: "Websablonok",
  nav: { label: "Az oldal részei", choose: "Választó", demos: "Demók", compare: "Összevetés" },
  theme: "Téma",
  hero: "Hétféleképpen vághatsz bele egy weboldalba vagy alkalmazásba. Válaszd a legkisebbet, amelyik még elbírja a feladatot.",
  stair: "A hét sablon",
  choose: {
    title: "Neked melyik kell?",
    intro: "Kapcsold be, amire ma szükséged van. Ami talán jövőre jön elő, az ráér, mert mindegyik sablonról fel lehet lépni a következőre.",
    noScript: "Ez a választó JavaScript nélkül nem működik. Lejjebb viszont mind a hét demónál ott van, mire való.",
    needs: {
      pages: "Néhány oldal",
      packages: "npm-csomagok vagy nehéz 3D",
      content: "Sok oldal vagy több nyelv",
      parts: "Alkalmazásszerű részek",
      login: "Bejelentkezés",
      data: "Saját adatbázis",
    },
    why: [
      "Eddig semmi olyat nem kapcsoltál be, amihez egy fájlnál több kellene.",
      "A sima HTML mellé TypeScriptet, npm-csomagokat és közös elemeket kapsz, a böngészőhöz pedig semmilyen framework nem jut el.",
      "Minden oldalt a tartalmadból épít fel, úgyhogy a 200. oldalhoz is elég megírnod egy szövegfájlt.",
      "Az oldalak statikusak maradnak, a React pedig csak azokhoz a részekhez töltődik be, amelyeknek tényleg kell.",
      "Minden a bejelentkezés mögött történik, az adatok pedig egy meglévő API-ból jönnek.",
      "Az oldalak, a fiókok és az adatbázis egy projektben vannak, úgyhogy egyetlen típushiba mindhármat megállítja. Ha a csapatod Next.js-ben dolgozik, abból is van változat.",
    ],
    both: "Vidd mindkettőt. A weboldal megy a fő címedre, az alkalmazás pedig sajátot kap, például app.example.com. Így mindkettő olyan kicsi maradhat, amilyen csak lehet.",
    and: " és ",
    open: "Nyisd meg: {name}",
  },
  demos: {
    title: "Mit tudnak?",
    intro: "Minden sablon a saját oldalán mutatja be magát. Kipróbálhatod, elolvashatod a kódot, ami éppen fut, és megnézheted, mivel vetettük össze.",
    for: "Neked való, ha",
    inDemo: "A demóban",
    button: "Nyisd meg a demót",
    js: "JavaScript",
    note: "Ennyi JavaScript van a demók első oldalán, tömörítve. Böngészőben mértük, a mérés napja {date} Az egyetlen HTML-fájl szkriptjében mindkét nyelv szövege benne van. Az Astro-oldal egy üveghatást rajzol WebGL-ben. A React-alkalmazás a saját mintaszerverét is magával hozza.",
  },
  templates: {
    "0-single-html": {
      name: "Egyetlen HTML-fájl",
      line: "Egy fájl, build nélkül, akár egy Claude Artifact.",
      for: "egy oldal vagy egy kis eszköz kell, ami elfér egyetlen fájlban, például landing page, kalkulátor, riport vagy artifact.",
      show: "Készíts meghívót, fordítsd meg a lapot, aztán nyomtasd ki vagy küldd el linkben.",
    },
    "1-vite-vanilla": {
      name: "Vite + vanilla TypeScript",
      line: "Néhány oldal, framework nélkül.",
      for: "néhány HTML-ben írt oldalad lesz, és kell hozzájuk TypeScript, npm-csomag vagy WebGL.",
      show: "Tervezz füzetet, lapozz bele, és nyomtasd ki az íveket a jó sorrendben.",
    },
    "2-astro-vanilla": {
      name: "Astro + vanilla JS",
      line: "Tartalmi oldalakhoz, sok aloldallal és több nyelven.",
      for: "sok oldalból álló, többnyelvű weboldalt építesz, amelynek a tartalmát agentek szerkesztik.",
      show: "Piszkáld meg a shadereket, nézz meg egy széket 3D-ben, görgess végig egy rögzített jelenetet, és figyeld a grafikont, amely minden képkockát mutat.",
    },
    "3-astro-react-islands": {
      name: "Astro + React-szigetek",
      line: "Statikus oldal néhány React-résszel.",
      for: "tartalmi oldalt csinálsz, amelyen néhány rész alkalmazásként viselkedik, mondjuk egy konfigurátor, egy foglalási űrlap vagy egy kisebb dashboard.",
      show: "Tervezz meg egy napot a nyomdaműhelyben. Egy kijelző megmutatja, melyik pillanatban érkezik meg a React.",
    },
    "4-react-spa": {
      name: "React-alkalmazás",
      line: "A böngészőben fut, bejelentkezés mögött, a meglévő API-dra építve.",
      for: "egy meglévő API-hoz kell bejelentkezés mögötti alkalmazás, például dashboard, adminfelület vagy belső eszköz.",
      show: "Vedd vissza a gépeket a pultnál. Aztán rontsd el a szervert, és nézd meg, hogyan vonja vissza magát a kattintásod.",
    },
    "5-tanstack-start-fullstack": {
      name: "Full-stack TanStack",
      line: "TanStack Start, fiókokkal és Postgres-adatbázissal.",
      for: "nyilvános oldalak, fiókok és saját adatok kellenek egy projektben, például foglalási oldalhoz, tagi felülethez vagy SaaS-hoz.",
      show: "Regisztrálj, és foglalj le egy gépet. Utána engedj rá 50 embert ugyanarra a napra.",
    },
    "5-nextjs-fullstack": {
      name: "Full-stack Next.js",
      line: "Ugyanaz az alkalmazás Next.js-szel, ugyanazzal az adatbázissal és tesztekkel.",
      for: "ugyanaz kell, mint a TanStackes változatnál, de a csapatod a Next.js-t ismeri, vagy a tárhelyedet ahhoz szabták.",
      show: "Foglalj le egy gépet, aztán nézd meg, mit kapsz a több JavaScriptért.",
    },
  },
  twice: {
    title: "Mit fizetsz a többért?",
    intro: "Ugyanazt kétszer is megépítettük, ellenőriztük, hogy a két változat ugyanúgy viselkedik, aztán lemértük, mennyit kell letöltenie a böngésződnek.",
    pairs: {
      editor: "Meghívószerkesztő, a teljes oldal",
      planner: "Füzettervező",
      read: "Egy oldal olvasnivalóval",
      plan: "Egy oldal tervezővel",
      list: "Lista adatbázisból",
    },
    note: "Ezek tömörített JavaScript-méretek, kivéve az első párt, ott a teljes oldalt mértük. A demók oldalain azt is megírjuk, miben jobb a másik.",
  },
  start: {
    title: "Hogyan vágj bele?",
    intro: "Egyetlen paranccsal átmásolod a sablont egy új mappába. Onnantól megáll a saját lábán, és jönnek vele a tesztek, a hostingfájlok meg a coding agenteknek szóló útmutató.",
  },
  footer: "A demók nyomdaműhelye kitalált, a mérések viszont a mieink.",
};
