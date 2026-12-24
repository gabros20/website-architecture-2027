import type { home as en } from "./home.en.ts";

export const home: typeof en = {
  title: "AI-agentek, amelyek kérdeznek, és túlélik a leállást",
  description:
    "Asszisztens, amelyik eszközöket használ, eléri a szolgáltatásaidat, és segítőket küld. Megkérdez, mielőtt bármit módosítana, és akkor is folytatja, ha leáll egy szerver.",
  name: "AI-agentek",
  lead: "Asszisztens, amelyik el is intézi, amit kérsz. Utánanéz, megírja, elküldi, megépíti. Megkérdez, mielőtt bármi kimenne a házból, és akkor is folytatja, ha közben leáll a szerver.",
  figures: {
    script: "JavaScript, a böngésződben mérve",
    wait: "alatt válaszolt a szerver",
    over: "múlva veszi át a munkát egy másik szerver, ha az első leállt",
    step: "lépésenként, hogy semmi se vesszen el",
  },
  what: {
    heading: "Mit tud?",
    text: "Csinálj egy fiókot, és bízz rá valamit. Itt egy szkript játssza a modellt, mert egy fizetős modell egy nyilvános oldalon hamar megdrágulna. A lenti angol mondatokat érti. Az eszközök, a kérdések és a segítők igaziak.",
    open: "Nyisd meg az asszisztenst",
    tries: [
      [
        "Send me an email about ink",
        "Megírja a levelet, aztán megáll. Pontosan látod, mi menne ki, és te döntesz róla.",
      ],
      [
        "Ask the team what ink costs",
        "Két segítő egyszerre néz utána. Bármelyiket megnyithatod, és figyelheted munka közben.",
      ],
      [
        "Remember that I write with green ink",
        "Innentől minden beszélgetés tud róla. Egyetlen oldalon látod mindazt, amit rólad tud.",
      ],
      ["Make a chart", "Kapsz egy diagramot a számaival, az összes változatával, és le is töltheted."],
    ],
  },
  plug: {
    heading: "Mi van, ha leáll a szerver?",
    text: "Egy agent percekig dolgozik, vagy napokig vár a válaszodra. Közben a szerverek újraindulnak. Két program ugyanazt a feladatot kapja. Papírt rendelnek, ha 40 eurónál olcsóbb. Válassz egy pillanatot, és húzd ki a dugót.",
    when: "Mikor álljon le a szerver?",
    moments: {
      never: "Semmikor",
      price: "Amikor az árat nézi",
      wait: "Amikor rád vár",
      order: "Amikor éppen rendel",
    },
    events: {
      model: "Megkérdezi a modellt, mi jön most",
      price: "Megnézi az árat",
      asks: "Megkérdezi tőled, rendelhet-e",
      yes: "Igent mondasz",
      order: "Megrendel 500 ívet",
      dies: "Leáll a szerver",
      goesOn: "Egy másik szerver folytatja",
      again: "Nem történik semmi, amíg újra nem próbálod",
      unknown: "Szól, hogy nem biztos a rendelésben",
      done: "Kész",
    },
    ours: "Ez a sablon",
    loop: "Ciklus a kérésen belül",
    orders: "Rendelés",
    calls: "Modellhívás",
    note: "A felvétel a sablon motorjáról és az AI SDK 7.1.16 streamText függvényéről készült, az SDK saját jóváhagyásával. Egy teszt az egészet újra lejátssza, és elbukik, ha itt bármi más látszik.",
  },
  why: {
    heading: "Miért pont ez?",
    text: "A legtöbb agent egy ciklus egy webes kérésen belül. Tíz másodpercig ezzel nincs is baj. Ez viszont minden lépést beír a Postgresbe, ami úgyis megvan, és csak utána kezdi a következőt.",
    table: "Ez a sablon és egy ciklus a kérésen belül",
    list: "Az agent",
    crash: "Rendelések, ha rendelés közben áll le",
    step: "Ennyivel hosszabb egy lépés",
    waits: "Meddig vár az igenedre",
    ours: "Ez a sablon",
    theirs: "Ciklus",
    days: "7 napig, bármelyik eszközön",
    store: "amíg az alkalmazásod őrzi az üzeneteket",
    measured: (when, queries) =>
      `Mérve: ${when}, Postgres 17-tel, ugyanazon a gépen. Egy lépés ${queries} rövid lekérdezés, így egy 1 ms-ra lévő adatbázis nagyjából ${queries} ms-ot tesz hozzá. Egy modell általában másodpercekig gondolkodik.`,
    wins: "Amiben mások jobbak",
    winsText:
      "Ha nem csak egy asszisztensnek kell túlélnie a leállást, hanem mondjuk egy öt rendszeren átmenő fizetésnek is, válaszd a Temporalt vagy a Workflow SDK-t. Azokkal bármelyik függvény folytatható, és felület is jár hozzájuk. Ez a motor csak egy asszisztens lépéseit ismeri, cserébe az adatbázisodon kívül semmi sem kell hozzá.",
    worth:
      "Ha pedig a válasz elfér egy kérésben, és kint semmit sem módosít, elég egy ciklus. Az AI-chat sablonban pont ilyen van.",
  },
  how: {
    heading: "Hogyan működik?",
    text: "Lépésről lépésre halad, és mindent leír, mielőtt megtenné. Ez a ténylegesen futó kód, egyenesen a projektből kiolvasva.",
    perform: {
      title: "Előbb leírja, aztán csinálja",
      text: "Az adatbázis megtudja, hogy egy eszköz indulni készül. Utána fut le az eszköz, végül bekerül az eredmény. Leállás után a következő szerver látja, mi történhetett meg.",
    },
    prepare: {
      title: "Ami csak olvas, újra futhat",
      text: "Egy árat kétszer is meg lehet nézni. Rendelni viszont nem szabad kétszer, ezért az asszisztens megtudja, hogy ez bizonytalan, és neked is szól.",
    },
    tool: {
      title: "Minden eszköz megmondja, mit kockáztat",
      text: "Ez itt levelet küld neked. A „confirm” azt jelenti, hogy pontosan erre a levélre kell igent mondania valakinek. Az az eszköz is kérdez, amelyik semmit sem árul el a kockázatáról.",
    },
    policy: {
      title: "Szabályok döntenek, nem a modell",
      text: "Idegenek szavai, személyes adatok és egy kijárat. Egy beszélgetés ebből kettőt kaphat meg. Ha összejön mind a három, ember dönt, így egy weboldalba rejtett mondat nem viheti ki a fájljaidat.",
    },
  },
  grow: {
    heading: "Hogyan nő tovább?",
    text: "Egy szkripttel indul, az adatbázis pedig a dev szerveren belül fut. Minden más csak beállítás, és amit nem állítasz be, az ott sincs.",
    table: "Amit bekapcsolhatsz",
    can: "Mit kap",
    how: "Hogyan",
    set: "Mit állítasz be",
    parts: {
      model: ["Igazi modell", "Claude, GPT, bármi az OpenRouterről, vagy ami a saját szervereden fut"],
      services: ["A megszokott szolgáltatások", "Mindenki a sajátját köti be MCP-n, és eszközönként dönt"],
      sandbox: ["Hely, ahol kódot futtathat", "Vercel Sandbox vagy saját szerver gVisorral. Hálózat és titkok nélkül"],
      github: ["Pull requestek", "Átírja a kódot, az ellenőrzésednek át kell mennie, a merge pedig emberé"],
      apps: [
        "Más programok is kérdezhetik",
        "Claude, ChatGPT vagy egy szerkesztő MCP-n, agentek A2A-n, chatablakok AG-UI-n",
      ],
    },
    nothing: "Semmit",
    more: "Fut a Vercelen, vagy Dockerrel egyetlen saját szerveren. Az óra, amelyik megtalálja a félbehagyott munkát, benne van.",
  },
  safe: {
    heading: "Mennyire biztonságos?",
    text: "Olyan modell nincs, amelyik soha nem dől be egy trükknek. Ezek az ígéretek ezért nélküle is állnak, és mindegyik mögött van egy teszt, ami elbukik, amint az ígéret már nem igaz.",
    test: "Teszt",
    poison: "Hiába rejt valaki titkos utasítást egy weboldalba, a fájljaidhoz nem jut hozzá.",
    yes: "Az igened pontosan arra szól, amit láttál, és csak egyszer.",
    rights: "Egy segítő soha nem tehet többet, mint az asszisztens, amelyik küldte.",
    changed: "Ha egy bekötött szolgáltatás átír egy eszközt, az kikapcsol, amíg meg nem nézted.",
    frame: "Az általa épített oldal nem látja a fiókodat, és nem telefonálhat haza.",
    budget: "A segítők együtt sem költhetnek többet, mint amennyit engedtél.",
  },
  use: {
    heading: "Neked való?",
    yes: "Jó választás",
    yesList: [
      "Ha az asszisztens egyvalakinek dolgozik, az ő szolgáltatásaival és fájljaival",
      "Ha a munkához idő kell, például kutatáshoz, jelentéshez, emlékeztetőhöz",
      "Ha kódot írna át, amit élesítés előtt még elolvas valaki",
    ],
    no: "Keress mást",
    noList: [
      "Ha elég egy chat, ami válaszol. Az AI-chat sablon fele ennyi alkatrészből megoldja",
      "Ha a folyamat lépései mindig ugyanazok. Egy sima program olcsóbb, és sosem rögtönöz",
      "Ha olyan döntés kell, amit senki sem néz meg, például hogy ki kapjon hitelt",
    ],
    all: "Az összes sablon",
    index: "https://website-architecture-2027.vercel.app/hu/",
  },
};

export const footer = "Ez az oldal a sablont mutatja be. Írd a helyére a saját szövegeidet és dizájntokenjeidet.";
