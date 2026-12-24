import type { home as en } from "./home.en.ts";

export const home: typeof en = {
  title: "AI-chat fiókokkal, forrásokkal és kerettel",
  description:
    "Chat egy nyelvi modellel, a saját fiókjaiddal és adatbázisoddal. A fájljaidból válaszol, megmutatja, hol találta, és megáll annál a keretnél, amit megadsz.",
  name: "AI-chat",
  lead: "Chat egy nyelvi modellel, a saját fiókjaiddal és a saját adatbázisoddal. A fájljaidból válaszol, megmutatja, mit hol talált, és leáll, mielőtt drága lenne.",
  figures: {
    script: "JavaScript, a böngésződben mérve",
    wait: "alatt válaszolt a szerver",
    again: "az ára annak, amit a Claude az imént már elolvasott",
    kinds: "féle fájlt tud elolvasni",
  },
  what: {
    heading: "Mit tud?",
    text: "Csinálj egy fiókot, és kérdezz tőle valamit. Minden igazi, csak a modell nem. Itt egy szkript válaszol, mert egy fizetős modell egy nyilvános oldalon hamar megdrágulna. Add meg a saját kulcsodat, és onnantól egy igazi modell felel.",
    open: "Nyisd meg a chatet",
    tries: [
      [
        "Töltsd újra válasz közben",
        "Onnan megy tovább, ahol tartott, akár egy másik eszközön is. A szerver akkor is végigírja a választ, ha senki sem nézi.",
      ],
      [
        "Adj hozzá egy PDF-et, és kérdezz róla",
        "A válaszban minden szám ahhoz a részhez visz, ahonnan az állítás jön. Ha a modell kitalál egy számot, abból nem lesz link.",
      ],
      [
        "Mondd meg, mi volt rossz",
        "A javításodból teszt lesz. Ha később átírod az utasításokat, egyetlen parancs újra felteszi ezeket a kérdéseket.",
      ],
      ["Nézd meg a felhasználásodat", "Látod, melyik nap mennyibe került, és mennyi maradt a keretedből."],
    ],
  },
  plan: {
    heading: "Mennyibe kerül egy hosszú beszélgetés?",
    text: "A modell minden kérdésnél elölről olvassa végig az egész beszélgetést. Amit az imént már látott, azt a szolgáltatók a töredékéért számolják, de csak ha egyetlen karakter sem változott benne. Elég, ha az utasításokban ott a pontos idő, és oda a kedvezmény.",
    model: "Modell",
    questions: "Kérdések a beszélgetésben",
    files: "Minden kérdésnél keres a fájljaidban",
    same: "Az eleje mindig ugyanaz",
    ours: "A sablon így csinálja",
    changes: "Az eleje változik",
    saved: (percent) => `A sablonnal itt ${percent} marad a zsebedben.`,
    nothing: "Egyetlen kérdésnél még nincs min spórolni. A másodiktól éri meg.",
    note: (tokens) =>
      `2026. december 24-i árak. Az utasításokra ${tokens.start}, egy kérdésre ${tokens.question}, a keresés találataira ${tokens.found}, egy válaszra ${tokens.answer} tokent számolunk. A gondolkodás ezen felül jön, a kedvezményhez pedig legalább ötpercenként kérdezni kell.`,
  },
  why: {
    heading: "Miért pont ez?",
    text: "A megszokott út az AI SDK saját React-hookja meg egy Markdown-csomag. Azokkal is megépítettük ugyanezt a chatablakot. Igazi böngészőben mindkettő ugyanazt a választ mutatja.",
    table: "Ez a chatablak és a useChattel készült",
    list: "A chatablak",
    ours: "Ez a sablon",
    theirs: "useChat",
    code: "Kód, React nélkül",
    resume: "Ha újratöltés után folytatná",
    postgres: "Postgres, úgyis ott van",
    redis: "külön Redis-szerver",
    measured:
      "2026. december 24-i mérés, AI SDK 7.1.16 és react-markdown 10.1.0 verzióval. Mindkettőt ugyanúgy tömörítettük. Amit a Redisről írunk, az AI SDK dokumentációjából való.",
    wins: "Amiben a useChat jobb",
    winsText:
      "Sokkal többféle tartalmat ismer, például típusos adatot vagy olyan komponenst, amit a modell választ ki. Vue-hoz, Svelte-hez és Angularhoz is létezik. A szerveren mi is az AI SDK-t használjuk, mert semmi más nem ért szót ennyi modellel.",
    worth: (saved) =>
      `Ha a chatednek szövegnél, forrásoknál és lépéseknél többet kell mutatnia, ${saved} nem sok érte.`,
  },
  how: {
    heading: "Hogyan működik?",
    text: "Kövess végig egy kérdést a válaszig. Ez a ténylegesen futó kód, egyenesen a projektből kiolvasva.",
    request: {
      title: "Ugyanaz a kérés, az utolsó bájtig",
      text: "Amit a modell elolvas, az mind az adatbázisból jön, mindig ugyanabban a sorrendben. A következő kérdésed csak a végére kerül, így a szolgáltató felismeri az elejét, és kevesebbet kér érte.",
    },
    money: {
      title: "Előbb félretesszük a pénzt",
      text: "Minden hívás előtt félreteszünk annyit, amennyibe legfeljebb kerülhet. Ha ez nem fér bele a keretedbe, meg sem kérdezzük a modellt. Utána a választ és a valódi árát együtt mentjük el.",
    },
    tool: {
      title: "A modell kéri, mi keresünk",
      text: "A modell csak annyit tud mondani, hogy keresni szeretne. A keresést ez a kód végzi, és csak annak a fájljaiban, aki kérdezett. Saját eszközt ugyanígy tudsz hozzáadni.",
    },
    page: {
      title: "Az oldal figyel",
      text: "A szavak úgy érkeznek, ahogy születnek. Ha megszakad a kapcsolat, az oldal újra elkéri ugyanazt a választ, és az elejétől megkapja.",
    },
  },
  grow: {
    heading: "Hogyan nő tovább?",
    text: "A modell csak egy beállítás. Kulcs nélkül indulsz, aztán bekötsz egy szolgáltatót, vagy mindent a saját szervereden tartasz.",
    table: "Ki válaszol",
    where: "Hol",
    who: "Ki válaszol",
    set: "Mit állítasz be",
    places: {
      computer: ["A saját géped", "Egy szkript, az adatbázis pedig a dev szerveren belül fut"],
      live: ["Éles", "Claude, GPT vagy bármi, ami az OpenRouteren elérhető"],
      own: ["Saját modell", "Ollama, vLLM vagy LM Studio. Egy szó sem hagyja el a szerveredet"],
    },
    nothing: "Semmit",
    more: "Nem csak beszélnie kellene, hanem csinálnia is valamit? A következő fokon eszközei vannak, más szolgáltatásokat is elér, és megkérdez, mielőtt bármi kimenne a házból.",
  },
  safe: {
    heading: "Mennyire biztonságos?",
    text: "Minden állítás mögött van egy teszt, ami elbukik, amint az állítás már nem igaz.",
    test: "Teszt",
    others: "Más beszélgetését senki sem olvashatja, és nem is folytathatja.",
    files: "Más fájljában senki sem találhat meg semmit.",
    script: "Bármit ír a modell, az nem futhat le a böngésződben, és idegen képet sem tölthet be.",
    links: "Egy linkkel senki sem nézhet be a belső hálózatodba.",
    limit: "Ötven egyszerre érkező kérdés sem tud átcsúszni a kereten.",
    down: "Ha a szolgáltató leáll, azért nem fizetsz.",
  },
  use: {
    heading: "Neked való?",
    yes: "Jó választás",
    yesList: [
      "Ha asszisztens kell az ügyfeleidnek vagy a csapatodnak",
      "Ha a saját dokumentumaidból kell válaszolni, forrással együtt",
      "Ha a termékedben mindenkinek saját kerete van",
    ],
    no: "Keress mást",
    noList: [
      "Ha egy meglévő termékbe egyetlen kérdés és egyetlen válasz kell. A full-stack sablonban van erre recept",
      "Ha az asszisztens levelet küldene, éjjel is dolgozna, vagy máshol módosítana valamit. Arra ott az AI-agentek sablon",
      "Ha emberek beszélgetnének egymással. Itt minden egy modell köré épül",
    ],
    all: "Az összes sablon",
    index: "https://website-architecture-2027.vercel.app/hu/",
  },
};

export const footer = "Ez az oldal a sablont mutatja be. Írd a helyére a saját szövegeidet és dizájntokenjeidet.";
