// The words of the print studio, the example of this template. A project of your own has none of them.
import type * as en from "./studio.en.ts";

export const studio: typeof en.studio = {
  tools: {
    nav: "Gépek",
    title: "Lefoglalható gépek",
    description:
      "Egy kis nyomdaműhely hat gépét lehet napokra kikölcsönözni. Nézd meg, mikor szabadok, válaszd ki a napokat, és foglalj online.",
    heading: "Foglalj gépet napokra",
    lead: "Válassz gépet és napokat, aztán vedd át a műhelyben.",
  },
  tool: {
    title: (name) => `${name}, napi bérlés`,
    description: (note, price, deposit) => `${note} A napi díj ${price}, a kaució ${deposit}.`,
    price: "Ár",
    perDay: (price) => `${price} naponta`,
    deposit: "Kaució",
    weight: "Súly",
    next: "A következő két hét",
    taken: "foglalt",
    free: "szabad",
    needAccount: "Fiók kell hozzá, hogy tudjuk, kinél van a gép.",
    signIn: "Lépj be a foglaláshoz",
  },
  form: {
    heading: "Foglald le",
    from: "Átvétel napja",
    days: "Napok száma",
    done: "Lefoglaltad. Ott van a foglalásaid között.",
    send: "Lefoglalás",
  },
  mine: {
    nav: "Foglalásaim",
    title: "Foglalásaim",
    heading: "Foglalásaim",
    empty: "Még semmit sem foglaltál",
    see: "Nézd meg a gépeket",
    table: "Foglalások",
    machine: "Gép",
    from: "Átvétel napja",
    days: "Napok",
    action: "Művelet",
    cancel: "Lemondás",
    out: "Nálad van",
  },
  leaving: {
    notYet: (day) => `Nálad van egy gépünk. A kölcsönzés utolsó napja: ${day}. Másnaptól törölheted a fiókodat.`,
    also: (n) => (n === 1 ? "Ezzel a foglalásodat is lemondod." : `Ezzel ${n} foglalásodat is lemondod.`),
  },
  machines: {
    "cylinder-press": {
      name: "Próbanyomó sajtó",
      note: "Egyszerre egy ívet nyom, legfeljebb A3-ast. Fabetűs plakátokhoz való.",
    },
    "platen-press": {
      name: "Tégelysajtó",
      note: "Képeslapokhoz és legfeljebb A5-ös ívekhez. A papírt kézzel adagolod.",
    },
    "screen-table": {
      name: "Szitanyomó asztal",
      note: "Egyszerre egy színt nyomsz papírra vagy textilre, legfeljebb 50 × 70 cm-es méretben.",
    },
    duplicator: {
      name: "Stencilgép",
      note: "Egy oldalból több száz példányt csinál, és mindegyik egy kicsit más lesz.",
    },
    guillotine: { name: "Papírvágó gép", note: "Egyszerre 40 ívet vág át, a hosszabb oldalon A3-ig." },
    "book-press": { name: "Könyvprés", note: "Éjszakára leszorítja a ragasztott könyveket. Négy A5-ös fér bele." },
  },
};

export const studioProblems: typeof en.studioProblems = {
  daysTaken: "A kért napok közül valamelyik már foglalt. Válassz másikat.",
  tooManyBookings: "Egyszerre legfeljebb 10 foglalásod lehet. Mondj le egyet, és máris belefér az új.",
  gone: "Ez a foglalás már nincs meg.",
  begun: "Ez a kölcsönzés már elkezdődött, ezért nem mondhatod le.",
  stillOut: "Nálad van még egy gépünk. Ha lejárt a kölcsönzés, törölheted a fiókodat.",
  date: "Válaszd ki, melyik napon veszed át.",
  past: "Ez a nap már elmúlt. Válaszd a mait vagy egy későbbit.",
  tooFar: "Legfeljebb egy évre előre foglalhatsz.",
  days: "Írd be, hány napra kéred.",
  wholeDays: "Csak egész napokra lehet foglalni.",
  minDays: "Legalább egy napra foglalj.",
  maxDays: "Legfeljebb 14 napra foglalhatsz.",
};
