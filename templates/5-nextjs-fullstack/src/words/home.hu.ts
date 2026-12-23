import type { home as en } from "./home.en.ts";

export const home: typeof en = {
  title: "Full-stack React Next.js-szel",
  description:
    "Fiókok, Postgres-adatbázis és oldalak egy projektben. Foglalj gépet, nézd meg, ahogy 50 ember csap le ugyanarra a napra, és olvasd el a kódot, ami dönt.",
  lead: "Next.js, fiókok és Postgres-adatbázis egyetlen projektben. Ezt az oldalt is ez rakta össze az imént.",
  figures: {
    script: "JavaScript, a böngésződben mérve",
    wait: "alatt válaszolt a szerver",
    machines: "gép van az adatbázisban",
    booked: "foglalás a mai naptól",
  },
  what: {
    heading: "Mit tud?",
    text: "Egy nyomdaműhely napokra adja kölcsön a gépeit. Nézd meg, mi szabad, csinálj fiókot, és foglalj le egyet. Minden tényleg működik, és le is mondhatod.",
  },
  race: {
    heading: "50 embernek kell ugyanaz a nap",
    text: "Nyomd meg a gombot, és a szerver egyszerre 50 foglalást küld az adatbázisnak. Ezt kétszer csinálja meg, két különböző kóddal.",
    start: "Indulhat az 50 kattintás",
    again: "Még egy kör",
    waiting: "50 ember vár.",
    got: "ember kapta meg a gépet az 50-ből",
    took: ", {ms} ms alatt.",
    checked: {
      title: "Ellenőrzés a kódban",
      text: "Szabad a nap? Akkor mentsük a foglalást. Ránézésre jó, sőt az egyszemélyes teszten is átmegy.",
    },
    keyed: {
      title: "Kulcs az adatbázisban",
      text: "Csak elmented a foglalást, a másodikat pedig az adatbázis visszadobja. A sablon így csinálja.",
    },
    live: (embedded) =>
      `Ez most élőben fut ${embedded ? "a szerveren belüli Postgresen" : "Postgresen"}, a valódi táblákkal. A próbafoglalások rögtön utána törlődnek.`,
  },
  why: {
    heading: "Miért pont ez?",
    text: "Ugyanezt a nyomdaműhelyt TanStack Starttal is megépítettük, és mindkettő átmegy ugyanazokon a foglalási teszteken.",
    table: "Ez az alkalmazás és a TanStack Start",
    list: "A gépek listája",
    ours: "Ez az alkalmazás",
    requests: "Kérés a megnyitáshoz",
    measured:
      "2026. december 23-i mérés az angol oldalakon, Next.js 16.5.3 és TanStack Start 1.170.1 verzióval. Minden fájlt ugyanúgy tömörítettünk.",
    wins: "Mit kapsz érte?",
    winsText:
      "Az oldalak maguk kérdezik le az adatbázist, és ez a kód a szerveren marad. A foglalás és a frissült oldal egyetlen válaszban jön vissza. Ráadásul a Next.js-t többen ismerik, és több tárhely meg csomag készül hozzá.",
    worth: (more) =>
      `Cserébe az első oldal ${more} JavaScripttel nehezebb. Ha a látogatóid lassú telefonról jönnek, válaszd a TanStack Startos változatot.`,
  },
  how: {
    heading: "Hogyan működik?",
    text: "Kövesd végig egy foglalás útját az űrlaptól az adatbázisig. Ez a ténylegesen futó kód, egyenesen a projektből kiolvasva.",
    read: {
      title: "Lekérdezés, ami tudja, ki kérdez",
      text: "Az oldal ezt hívja meg, és a te foglalásaidat kapja vissza. Hogy ki vagy, azt magának nézi meg, így egyik oldal sem kérheti le véletlenül a másét.",
    },
    call: {
      title: "Egy függvény a módosításhoz",
      text: "Az űrlap úgy hívja meg, mint bármelyik függvényt. Mielőtt lefutna, a szerver megnézi, hogy beléptél-e, és hogy minden mező megfelel-e a szabályoknak, mert az űrlapot bárki kikerülheti.",
    },
    store: {
      title: "Mindent vagy semmit",
      text: "Három nap egyetlen foglalás, benne három nappal. Ha akár egy is foglalt közülük, semmi sem mentődik el.",
    },
    key: {
      title: "Az adatbázis dönt",
      text: "A gép és a nap együtt adja a kulcsot, ezért egy napot csak egyszer lehet elmenteni. Ezt semmilyen kód nem tudja megkerülni.",
    },
  },
  grow: {
    heading: "Hogyan nő tovább?",
    text: "Egyetlen beállítással jutsz el a mintaadattól az éles adatig. A kód mind a négy helyen ugyanaz.",
    table: "Hol vannak az adatok",
    where: "Hol",
    database: "Adatbázis",
    set: "Mit állítasz be",
    places: {
      computer: ["A saját géped", "A Postgres a dev szerveren belül fut, hat mintagéppel"],
      tests: ["Tesztek", "Ugyanaz a Postgres, minden futásnál újra és üresen"],
      preview: ["Előnézet", "Az adatbázis egy másolata, amit utána kidobsz"],
      live: ["Éles", "A saját Postgresed, legyen Neon, Supabase, RDS vagy saját szerver"],
    },
    nothingToInstall: "Semmit sem kell telepíteni vagy elindítani",
    nothingToSet: "Semmit",
  },
  safe: {
    heading: "Mennyire biztonságos?",
    text: "Minden állítás mögött van egy teszt, ami elbukik, amint az állítás már nem igaz.",
    test: "Teszt",
    cancel: "Más foglalását senki sem mondhatja le.",
    signOut: "A kilépés az ellopott süti ellen is véd.",
    guess: "Öt próbálkozás után nem lehet tovább találgatni a jelszót.",
    crossSite: "Más weboldal nem módosíthat semmit a nevedben.",
    scripts: "A böngésző csak azokat a szkripteket futtatja, amelyeket ez a szerver küldött.",
    errors: "Belső hibaüzenetet sosem látsz.",
  },
  use: {
    heading: "Neked való?",
    yes: "Jó választás",
    yesList: [
      "Foglalásokhoz, rendelésekhez, tagi oldalakhoz és belső eszközökhöz",
      "Ha ugyanazt az adatot többen is módosítják",
      "Ha nyilvános oldalak és zárt rész kell egy projektben",
    ],
    no: "Keress mást",
    noList: [
      "Ha a weboldal csak tartalmat mutat. Az Astro jóval kevesebb kódot küld",
      "Ha egy meglévő API-hoz kell felület. A React-alkalmazás egyszerűbb",
      "Ha minden kilobájt számít. A TanStack Start kevesebbel is megoldja ugyanezt",
    ],
    all: "Az összes sablon",
    index: "https://website-architecture-2027.vercel.app/hu/",
  },
};

export const footer =
  "A nyomdaműhely csak mintatartalom. Írd át a szövegeket, az adatokat és a dizájntokeneket a sajátodra.";
