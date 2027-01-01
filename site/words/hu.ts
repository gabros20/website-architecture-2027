// A magyar szövegek. Ugyanazok a kulcsok, mint az en.ts-ben, de külön megírva, nem lefordítva.
import type { Words } from "./en.ts";

export const hu: Words = {
  meta: {
    title: "Websablonok",
    description: "Tíz kiindulópont, egyetlen HTML-fájltól az agentekkel teli szerverig. Nézd meg a demókat, hogy melyik mennyit nyom, és vidd a legkisebbet, ami elég.",
  },
  skip: "Ugrás a tartalomhoz",
  brand: "Websablonok",
  nav: { label: "Az oldal részei", choose: "Választó", demos: "Demók", compare: "Összevetés" },
  theme: "Téma",
  hero: "Tízféleképpen vághatsz bele egy weboldalba, egy alkalmazásba vagy valamibe, amiben AI is van. Válaszd a legkisebbet, amelyik még elbírja a feladatot.",
  stair: "A tíz sablon",
  choose: {
    title: "Neked melyik kell?",
    intro: "Kapcsold be, amire ma szükséged van. Ami talán jövőre jön elő, az ráér: egy weboldallal bármikor továbbléphetsz a következő sablonra, egy alkalmazáshoz pedig blokkonként jönnek az új funkciók. A chat egyébként nem a webshop fölött áll, hanem mellette.",
    noScript: "Ez a választó JavaScript nélkül nem működik. Lejjebb viszont mind a tíz demónál ott van, mire való.",
    needs: {
      pages: "Néhány oldal",
      packages: "npm-csomagok vagy nehéz 3D",
      content: "Sok oldal vagy több nyelv",
      parts: "Alkalmazásszerű részek",
      login: "Bejelentkezés",
      data: "Saját adatbázis",
      chat: "AI-chat",
      agent: "AI, ami el is intézi",
      service: "Agentek külön szerveren",
    },
    why: [
      "Eddig semmi olyat nem kapcsoltál be, amihez egy fájlnál több kellene.",
      "A sima HTML mellé TypeScriptet, npm-csomagokat és közös elemeket kapsz, a böngészőhöz pedig semmilyen framework nem jut el.",
      "Minden oldalt a tartalmadból épít fel, úgyhogy a 200. oldalhoz is elég megírnod egy szövegfájlt.",
      "Az oldalak statikusak maradnak, a React pedig csak azokhoz a részekhez töltődik be, amelyeknek tényleg kell.",
      "Minden a bejelentkezés mögött történik, az adatok pedig egy meglévő API-ból jönnek.",
      "Az oldalak, a fiókok és az adatbázis egy projektben vannak, úgyhogy egyetlen típushiba mindhármat megállítja. Ha a csapatod Next.js-ben dolgozik, abból is van változat.",
      "A kérdésekre egy modell válaszol a feltöltött fájlokból, és azt is megmutatja, hol olvasta. Fiókok, mentett beszélgetések és költési keret is van benne.",
      "Az asszisztens eszközöket használ, megkérdez, mielőtt bármi kimenne, és leállás után folytatja. Amit a chat tud, azt ez is tudja.",
      "Az agentek saját szerveren dolgoznak, és bármelyik weboldal, terminál vagy alkalmazás adhat nekik feladatot. Nincsenek oldalak és fiókok, úgyhogy egy gépen sok agent elfér.",
    ],
    both: "Vidd mindkettőt. Az egyik megy a fő címedre, a másik pedig sajátot kap, például app.example.com. Így mindkettő olyan kicsi maradhat, amilyen csak lehet.",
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
    "6-ai-chat": {
      name: "AI-chat",
      line: "Chat, amelyik olvassa a fájljaidat, és tartja a keretet.",
      for: "bejelentkezett embereknek kell chat egy nyelvi modellel, például ügyfélszolgálat, korrepetitor vagy a dokumentumaidat ismerő asszisztens.",
      show: "Húzd el a csúszkát, és nézd meg, mennyibe kerül egy hosszú beszélgetés. Aztán lépj be, és kérdezz. A modellt egy szkript játssza, úgyhogy ingyen van.",
    },
    "7-ai-agents": {
      name: "AI-agentek",
      line: "Asszisztens, amelyik el is intézi, de előbb megkérdez.",
      for: "olyan asszisztens kell, amelyik utánanéz, ír, elküld, időzítve dolgozik vagy kódot módosít, egyedül vagy segítőkkel.",
      show: "Húzd ki a szervert, miközben az asszisztens papírt rendel, és nézd meg, melyik program rendel kétszer.",
    },
    "8-agent-service": {
      name: "Agentszerver",
      line: "Kis szerver agenteknek, weboldal nélkül.",
      for: "olyan agentek kellenek, amelyek akkor is dolgoznak, amikor senki sem figyel, akár egy weboldalnak, akár a terminálnak, akár egymásnak.",
      show: "Adj tizenkét feladatot két szervernek, kapcsold le az egyiket, és nézd meg, hogyan fejez be mindent a másik.",
    },
  },
  blocks: {
    title: "Mit tehetsz hozzá később?",
    /** {count}: ennyi blokk van, {pages}: ennyinek vannak oldalai. */
    intro: "A full-stack alkalmazásokba, az AI-chatbe és az asszisztensbe {count} blokk illik. Egyetlen parancs beteszi, amelyik kell, a tábláival és a tesztjeivel együtt. Közülük {pages} kész oldalakat is hoz. Onnantól a kód a tiéd, és mindegyik blokk leírja, meddig tart, és hogyan építhetsz rá.",
    groups: [
      {
        title: "Emberek",
        list: {
          teams: "Többen dolgoznak ugyanazokkal az adatokkal, és a tulajdonos dönti el, kit enged be.",
          staff: "A saját embereid megkeresnek egy fiókot, és ha kell, felfüggesztik.",
          profile: "Mindenki maga írja át a nevét, ha változott.",
          "second-step": "A jelszó után hat számjegy is kell egy appból.",
          keys: "Egy szkript vagy egy másik szolgáltatás valakinek a nevében dolgozik.",
        },
      },
      {
        title: "Űrlapok és fájlok",
        list: {
          forms: "Kapcsolati oldal, és hozzá egy postaláda, ahol a munkatársaid elolvassák, ami érkezett.",
          uploads: "A nagy fájlok a böngészőből egyenesen a tárhelyedre mennek.",
          agreed: "Ki, mikor és pontosan milyen szövegre mondott igent.",
          lists: "Hosszú listák, amelyek az utolsó oldalon is gyorsak.",
        },
      },
      {
        title: "Foglalás",
        list: {
          booking: "A látogató kiválaszt egy szabad időpontot, és mindketten megkapjátok e-mailben, naptárba tehető formában.",
          holds: "Amit egyszerre csak egyvalaki használhat, például egy szoba vagy egy autó.",
        },
      },
      {
        title: "Pénz",
        list: {
          selling: "Kurzusok, előfizetések és kreditek, Stripe-os fizetéssel.",
          access: "Ki mit használhat, meddig és hányszor.",
        },
      },
      {
        title: "AI",
        list: {
          ai: "Egy modell szöveget ír az oldaladra, amíg bele nem fut a keretbe, amit megadtál.",
          agents: "Az oldalaid munkát adhatnak a saját szervereden futó agenteknek.",
        },
      },
      {
        title: "Üzenetek és más programok",
        list: {
          notices: "Csengő a fejlécben, ami szól, ha történt valami.",
          smtp: "Levélküldés bármelyik szolgáltatóval vagy a saját szerveredről.",
          webhooks: "Más szolgáltatások jelzik, ha történt valami, a hamis jelzések pedig kint maradnak.",
          "public-api": "Címek, amelyeket az ügyfeleid programjai hívhatnak.",
        },
      },
      {
        title: "Üzemeltetés",
        list: {
          jobs: "Ami ráér, később fut le, és ha nem sikerül, újra próbálja.",
          limits: "Senki sem küldheti el az űrlapodat percenként ötszázszor.",
          faults: "Minden újfajta hibáról üzenetet kapsz, de csak egyet.",
          watch: "Ötpercenként megnézi, hogy minden úgy van-e, ahogy lennie kell.",
          mend: "Ha valami végleg elakadt, a munkatársaid döntik el, kapjon-e még egy esélyt.",
          history: "Hónapok múlva is látod, ki mit változtatott meg.",
          ops: "Éjszaka egy agent nézi meg a riasztást, és szól, ha nem boldogul vele.",
        },
      },
    ],
    note: "Van, amelyik másikat is hoz magával. A foglaláshoz például kell az a szabály, ami szabadon tartja az időpontot, ezért az is vele érkezik.",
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
      chat: "Chatablak, a React nélkül számolva",
    },
    note: "Ezek tömörített JavaScript-méretek, kivéve az első párt, ott a teljes oldalt mértük. A demók oldalain azt is megírjuk, miben jobb a másik.",
  },
  start: {
    title: "Hogyan vágj bele?",
    intro: "Egyetlen paranccsal átmásolod a sablont egy új mappába. Onnantól megáll a saját lábán, és jönnek vele a tesztek, a hostingfájlok meg a coding agenteknek szóló útmutató.",
  },
  footer: "A demók nyomdaműhelye kitalált, a mérések viszont a mieink.",
};
