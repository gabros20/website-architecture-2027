import type * as en from "./second-step.en.ts";

export const secondStepWords: typeof en.secondStepWords = {
  title: "Második lépés a belépésnél",
  text: "A jelszavad után egy kódot is kérünk a telefonodról. Így az sem tud belépni, aki megszerezte a jelszavadat.",
  noPassword: "Az első lépés a jelszó, ennek a fióknak viszont még nincs. Előbb állíts be egyet.",
  password: "Jelszó",
  begin: "Bekapcsolás",
  isOn: "Bekapcsolva",
  on: {
    app: "1. Olvasd be az alkalmazásoddal",
    scan: "Bármelyik kódgeneráló jó hozzá, például a jelszókezelőd vagy a Google Authenticator.",
    picture: "QR-kód az alkalmazásodhoz",
    here: "Ezen az eszközön van az alkalmazás",
    key: "Vagy írd be ezt a kulcsot:",
    spare: "2. Tedd el ezeket a kódokat",
    keep: "Mindegyikkel egyszer beléphetsz telefon nélkül. Csak most mutatjuk meg őket. Olyan helyre tedd, ahol akkor is megvannak, ha a telefonod elveszett.",
    copy: "Kódok másolása",
    copied: "Kimásolva",
    last: "3. Írd be, amit az alkalmazás mutat",
    code: "Hat számjegy",
    send: "Bekapcsolás",
  },
  off: {
    text: "Új telefonod van, vagy elfogytak a kódjaid? Kapcsold ki, aztán újra be. Ilyenkor új kulcsot és tíz új kódot kapsz.",
    send: "Kikapcsolás",
  },
  ask: {
    title: "Kérjük a kódodat",
    text: "Nyisd meg az alkalmazást a telefonodon, és írd be a hat számjegyet, amit mutat.",
    code: "Hat számjegy",
    send: "Belépés",
    lost: "Nincs nálam a telefonom",
    spare: {
      text: "Írj be egyet a tíz kódból, amit a bekapcsoláskor eltettél. Mindegyik egyszer használható.",
      code: "Az egyik kódod",
      back: "Inkább az alkalmazással",
    },
    again: "Kezdem újra a jelszóval",
  },
};

export const secondStepProblems: typeof en.secondStepProblems = {
  appCode: "Írd be a hat számjegyet az alkalmazásból.",
  spareCode: "Írd be az egyik kódodat.",
  INVALID_CODE: "Nem jó ez a kód. Az alkalmazás harminc másodpercenként újat mutat.",
  INVALID_BACKUP_CODE: "Nem jó ez a kód, vagy már felhasználtad.",
  INVALID_TWO_FACTOR_COOKIE: "Ez túl sokáig tartott. Kezdd újra a jelszóval.",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "Ötször volt rossz a kód. Kezdd újra a jelszóval.",
  secondStep: "Ennél a fióknál van második lépés. A jelszavaddal lépj be, utána a kóddal.",
};
