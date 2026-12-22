import type { DemoWords } from "./words.en.ts";

export const hu: DemoWords = {
  title: "React-alkalmazás bejelentkezés mögött",
  description:
    "Böngészőben futó React-alkalmazás bejelentkezés mögött, a meglévő API-dra építve. Mintaadatokkal ki is próbálhatod.",
  brand: "React-alkalmazás",
  openApp: "Alkalmazás megnyitása",
  lead: "A böngészőben fut, bejelentkezés mögött, és egy már meglévő API-val dolgozik.",
  figures: {
    script: "JavaScript, a te böngésződben mérve",
    paint: "telt el, mire megláttál valamit",
    files: "HTML-fájl szolgál ki minden címet",
  },
  what: {
    title: "Mit tud?",
    text: "Képzelj el egy nyomdaműhelyt, amelyik kölcsönadja a gépeit. A pultnál nézik, mi van kint és mi késik, és veszik vissza a gépeket. Egész nap ezt csinálják, úgyhogy minden kattintásra azonnal történnie kell valaminek.",
    whole:
      "Itt van az egész alkalmazás is, bejelentkezéssel, szűrőkkel, űrlappal és olyan mintaadatokkal, amelyeket csak te látsz.",
  },
  lab: {
    title: "Egy kattintás, két lista",
    text: "Vegyél vissza egy gépet bármelyik listában. Mindkettő megkapja a kattintást, és ugyanazt a szervert kérdezi.",
    speed: "A szerver sebessége",
    speeds: { fast: "Gyors", normal: "Átlagos", slow: "Lassú" },
    fails: "A szerver hibázik",
    restart: "Elölről",
    askFirst: {
      title: "Előbb kérdez",
      text: "Ez a lista csak akkor változik, amikor a szerver már válaszolt.",
      undone: "Nem változott semmi, és még ezt is ki kellett várnod.",
    },
    showFirst: {
      title: "Előbb mutat",
      text: "Ez rögtön átíródik. A sablon is így csinálja.",
      undone: "A lista visszaállt.",
    },
    back: "Visszajött",
    takeBack: "Visszavétel",
    saidNo: "A szerver nemet mondott.",
    waiting: "Várunk a szerverre.",
    nothing: "Még nem kattintottál.",
    seen: "telt el a kattintásod és a változás között.",
  },
  why: {
    title: "Miért pont ez?",
    text: "Az API már megvan, úgyhogy ennek a projektnek nem kell saját szerver. Azt kell csak eldönteni, hogyan beszéljen az API-val.",
    table: "Így beszélhetsz a szerverrel",
    way: "Megoldás",
    worksWith: "Mivel működik",
    ours: "ezt használja",
    fetch: "fetch és egy séma",
    anyApi: "Bármilyen API-val, bármilyen nyelven írták",
    typescript: "TypeScriptben írt szerverrel, ugyanabban a projektben",
    effect: "Effecttel írt szerverrel",
    measured:
      "2026. december 22-i mérés ugyanazzal a két hívással és egy űrlapellenőrzéssel, minifikálva és tömörítve.",
    others: "Amiben a többi jobb",
    othersText:
      "tRPC-vel vagy oRPC-vel nem kell a böngészőben leírnod a válaszokat, mert a típusok egyenesen a szerver kódjából jönnek. Ha a szerver a tiéd, és TypeScriptben írtad, ennyivel is kevesebbet kell gépelned.",
    othersThen: "Ilyenkor először a Full-stack React sablont nézd meg. Abban a szerver is benne van.",
  },
  how: {
    title: "Hogyan működik?",
    text: "Kövess végig egy kölcsönzést az API-tól a képernyőig és vissza. Lent az a kód látszik, amelyik tényleg fut, egyenesen a projektből beolvasva.",
    schema: {
      title: "Írd le, milyen a válasz",
      text: "Egy kölcsönzést egyetlen séma ír le. A TypeScript-típusok is ebből jönnek, úgyhogy csak egyszer kell megírnod őket.",
    },
    check: {
      title: "Ellenőrizz minden választ",
      text: "Az API-val egyetlen függvény beszél, és minden választ összevet a sémájával. Ha a backendben átírnak egy mezőt, itt kapsz hibát, és nem egy üres cellát találsz a képernyőn.",
    },
    load: {
      title: "Betöltés még a megnyitás előtt",
      text: "A route már akkor tölteni kezd, amikor a link fölé viszed az egeret. A szűrő és a keresés benne van a címben, úgyhogy ha elküldöd egy kollégának, ugyanazt a listát látja.",
    },
    undo: {
      title: "Előbb mutatja, és ha kell, visszaállítja",
      text: "A lista rögtön átíródik. Ha a szerver visszautasítja, csak az az egy sor ugrik vissza. A fenti második lista mögött ez a kód dolgozik.",
    },
  },
  grow: {
    title: "Hogyan nő tovább?",
    text: "Akkor is belevághatsz, ha a backend még nincs kész. Addig egy minta-API áll a helyén, és ugyanaz a teszt ellenőrzi mindkettő válaszait.",
    table: "Honnan jönnek az adatok",
    where: "Hol",
    data: "Adat",
    set: "Mit állítasz be",
    nothing: "Semmit",
    computer: ["A gépeden", "A minta-API, a dev szerverben"],
    tests: ["Tesztek", "Minta-API, minden tesztnek egy friss"],
    preview: ["Preview vagy demó", "A minta-API, a böngészőben"],
    live: ["Éles", "A saját API-d"],
  },
  safe: {
    title: "Mennyire biztonságos?",
    text: "Minden kérést az API-nak kell ellenőriznie, mert a saját böngészőjében bárki bármit átírhat. Az alkalmazás a maga oldalán a következőkre figyel, és mindegyikhez tartozik teszt.",
    test: "Teszt:",
    claims: {
      redirect: "Egy bejelentkezési link nem vihet át másik weboldalra.",
      shape: "Hibás szerkezetű adat nem jut el a képernyőig.",
      undo: "Amit a szerver visszautasít, az visszaáll, de csak az.",
      login: "Bejelentkezés nélkül a belépőoldalt kapod.",
      policy: "A böngésződ csak az alkalmazás saját szkriptjeit futtatja.",
      address: "Hibás cím esetén a megszokott listát látod.",
    },
  },
  use: {
    title: "Neked való?",
    yes: "Jó választás",
    no: "Keress mást",
    good: [
      "Dashboardok, adminfelületek és belső eszközök",
      "Új felület egy már működő API-hoz",
      "Képernyők, amelyek előtt órákig dolgoznak",
    ],
    bad: [
      "Olyan oldalak, amelyeket a keresőknek is olvasniuk kell, mert ez itt üres, amíg a JavaScript le nem fut",
      "Olyan projekt, ahol az adat is a tiéd. Ahhoz ott a Full-stack React, adatbázissal együtt",
      "Weboldal néhány interaktív résszel, mert az Astro + React-szigetek kevesebbet küld a böngészőnek",
    ],
    all: "Mind a hat sablon",
    allAt: "https://website-architecture-2027.vercel.app/hu/",
  },
  footer: "A nyomdaműhely csak mintatartalom. Írd át a szövegeket, az adatokat és a tokeneket a sajátodra.",
};
