// What somebody reads who makes a key for a script of theirs.
import type * as en from "./keys.en.ts";

export const keyWords: typeof en.keyWords = {
  title: "API-kulcsok",
  about:
    "Amelyik programnak kulcsot adsz, az a te nevedben dolgozik. Mindegyik kapjon sajátot, így külön-külön is visszavonhatod őket.",
  none: "Még nincs kulcsod.",
  make: {
    title: "Új kulcs",
    name: "Mire kell?",
    may: "Mit tehet?",
    days: "Meddig legyen érvényes?",
    send: "Kulcs létrehozása",
    again:
      "A kulcs akkor is működik, ha már kiléptél. Ezért kérjük, lépj be még egyszer, utána öt perced van létrehozni.",
    signIn: "Belépés újra",
  },
  may: { read: "Csak olvashat", write: "Olvashat és módosíthat" },
  days: { 30: "30 nap", 90: "90 nap", 365: "Egy év" },
  made: {
    title: "Az új kulcsod",
    text: "Most másold oda, ahol a programod megtalálja. Mi csak az ujjlenyomatát őrizzük meg, így később senki sem tudja újra megmutatni.",
    copy: "Másolás",
    copied: "Kimásolva",
  },
  over: "Lejárt",
  ends: "Érvényes eddig:",
  ended: "Lejárt ekkor:",
  used: "utoljára használva:",
  unused: "még nem használta semmi",
  remove: { ask: "Ami használja, az azonnal leáll.", yes: "Törlés", no: "Maradjon" },
};

export const keyProblems: typeof en.keyProblems = {
  keyName: "Írd be, mire kell a kulcs.",
  keyMay: "Válaszd ki, mit tehet a kulcs.",
  keyDays: "Válaszd ki, meddig legyen érvényes.",
  tooManyKeys: "Már 20 kulcsod van, több nem fér el. Törölj egyet, amelyikre nincs szükséged.",
};
