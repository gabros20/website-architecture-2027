// A kezdőlap szövegei, azé, amelyik a sablont mutatja be.
import type en from "./en.home.ts";

export default {
  "home.title": "Vite + vanilla TypeScript",
  "home.description":
    "Néhány oldal, framework nélkül. A füzettervező megmutatja, mire képes a sima TypeScript, és mennyit nyom a React mellett.",
  "home.brand": "Vite + TypeScript",
  "home.lead": "Néhány oldal, framework nélkül.",
  "figures.script": "JavaScript, a böngésződben mérve",
  "figures.paint": "telt el, mire láttál valamit",
  "figures.packages": "csomag a böngészőben",
  "try.title": "Mit tud?",
  "try.text":
    "Ha pár ívből füzetet hajtogatsz, az oldalak elég furcsa sorrendbe kerülnek. Ezt számolja ki helyetted a tervező. Állíts az oldalszámon, lapozz bele a füzetbe, vagy bökj rá egy ívre, és megmutatja, hol köt ki a négy oldala.",
  "why.title": "Miért pont ez?",
  "why.text":
    "Sima HTML-t, CSS-t és TypeScriptet írsz. Hogy kiderüljön, mit nyersz vele és mit fizetsz érte, ugyanezt a tervezőt Reacttel is megépítettük.",
  "why.label": "A tervező Reacttel és React nélkül",
  "why.planner": "A tervező",
  "why.lines": "Megírandó sor",
  "why.jsPlain": "1,4 KB",
  "why.jsReact": "57,6 KB",
  "why.method":
    "2026. december 23-i mérés Vite 8.4-gyel és React 19.3-mal, tömörítve. Egy teszt mindkettőben ugyanazt kattintotta végig, és ugyanazt az oldalt kapta. A számolást mindkettő ugyanazzal a kóddal végzi, az nincs benne a sorokban.",
  "why.wins": "Amiben a React jobb",
  "why.winsText":
    "Kevesebbet kell írnod, és nem tudod elfelejteni frissíteni az oldal egy eldugott sarkát. Itt neked kell megmondanod, mi változzon egy kattintás után.",
  "why.winsLimit": "Egyetlen tervezőnél ez belefér. Ha már tíz van, és egymásra épülnek, lépj egy fokkal feljebb.",
  "how.title": "Hogyan működik?",
  "how.text":
    "Kövesd végig a tervezőt az oldaltól a forduló lapig. Minden lépés mellett a ténylegesen futó kódot látod, egyenesen a projektből.",
  "how.page": "Az oldalt egyszer írod meg",
  "how.pageText":
    "Sima HTML. A fejléc, a lábléc és a tervező közös darabok, a szövegek pedig nyelvenként egy-egy fájlban vannak. A Vite buildkor rakja össze őket, úgyhogy a látogató kész oldalt kap.",
  "how.load": "Csak az töltődik be, ami kell",
  "how.loadText":
    "Az elements mappa minden fájlja egy saját HTML-tag. Ez a kód megnézi, melyik szerepel az oldalon, és csak annak a fájlját tölti be. A hajtogatós oldalra így sosem jön le a tervező.",
  "how.think": "A számolás külön van",
  "how.thinkText":
    "Hogy melyik oldal melyik ívre jut, azt egy sima függvény dönti el. A képernyőről semmit sem tud, ezért egy teszt pillanatok alatt végigpróbál minden füzetet 4-től 64 oldalig.",
  "how.draw": "A rajzolás az elem dolga",
  "how.drawText":
    "Az elem figyeli a kattintásaidat, és átírja az oldalt. Egy lap átfordítása egyetlen class, a mozgást a CSS intézi.",
  "grow.title": "És ha kinövöd?",
  "grow.text":
    "Keresd meg, mire lesz szükséged legközelebb. Az első három itt is megoldható, az utolsó kettőnél ideje továbblépni.",
  "grow.label": "Mire van szükséged, és mit tegyél",
  "grow.need": "Erre van szükséged",
  "grow.do": "Ezt csináld",
  "grow.page": "Még egy oldal",
  "grow.pageDo": "Nyelvenként egy mappa index.html fájllal, és egy link a fejlécbe",
  "grow.package": "Egy npm-csomag, például grafikonhoz vagy 3D-jelenethez",
  "grow.packageDo": "Add hozzá a bun add paranccsal, és abban az elemben importáld, amelyiknek kell",
  "grow.form": "Űrlap, ami el is küld valamit",
  "grow.formDo": "Backend vagy űrlapszolgáltatás kell hozzá, és a címét a security policyba is vedd fel",
  "grow.many": "Az ötödik egyforma oldal, vagy rengeteg lefordított tartalom",
  "grow.manyDo": "Astro + vanilla JS. Az elemeket és a stílusokat úgy viheted át, ahogy vannak",
  "grow.login": "Bejelentkezés vagy közösen használt adat",
  "grow.loginDo": "React-alkalmazás vagy Full-stack React. Az src/lib fájljait viheted magaddal",
  "safe.title": "Mennyire biztonságos?",
  "safe.text":
    "Amit kiteszel, az csak pár fájl. Nincs szerverprogram és nincs adatbázis, amit fel lehetne törni. Mindegyik állítás mögött teszt van.",
  "safe.noScript": "JavaScript nélkül is megkapod az íveket, csak rajz helyett listában.",
  "safe.scripts": "A böngésző csak az oldal saját szkriptjeit futtatja.",
  "safe.address": "Elrontott címből is működő füzet lesz.",
  "safe.once": "Minden oldal pontosan egyszer szerepel az íveken.",
  "safe.print": "Nyomtatáskor minden lapra egy ív egyik oldala jön ki, és semmi más.",
  "safe.lazy": "Egy oldal csak azt tölti be, amit használ.",
  "safe.test": "Teszt:",
  "use.title": "Neked való?",
  "use.good": "Jó választás",
  "use.small": "Két-öt oldalas webhely",
  "use.campaign": "Kampány, portfólió vagy esemény oldala",
  "use.piece": "Egyetlen interaktív darab, például kalkulátor vagy 3D-jelenet",
  "use.prototype": "Prototípus, amit talán meg is tartasz",
  "use.bad": "Keress mást",
  "use.file": "Egyetlen oldal, amit fájlként küldenél el, mert arra ott az Egyetlen HTML-fájl sablon",
  "use.content":
    "Blog, katalógus vagy sok fordítandó szöveg. Az ilyen oldalakat az Astro + vanilla JS építi meg a tartalomból",
  "use.login": "Bármi, amihez be kell jelentkezni",
  "use.all": "Mind a hat sablon",
  "use.allUrl": "https://website-architecture-2027.vercel.app/hu",
} satisfies Record<keyof typeof en, string>;
