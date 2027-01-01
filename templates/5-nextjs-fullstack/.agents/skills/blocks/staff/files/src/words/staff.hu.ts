// What only the people see who run the product.
import type * as en from "./staff.en.ts";

export const staffWords: typeof en.staffWords = {
  title: "Felhasználók",
  area: "Üzemeltetés",
  find: {
    label: "Név vagy e-mail-cím",
    send: "Keresés",
    all: "Mindenki",
    none: "Nincs találat.",
    more: "Ez az 50 legújabb fiók. A többit kereséssel találod meg.",
  },
  email: "E-mail-cím",
  since: "Regisztrált",
  unconfirmed: "Nincs megerősítve",
  suspended: "Felfüggesztve",
  isStaff: "Ő is a csapat tagja, ezért itt senki sem függesztheti fel.",
  reasons: {
    spam: "Spam",
    abuse: "Megszegi a szabályokat",
    money: "Gond van a fizetéssel",
    security: "Más jutott be a fiókba",
    other: "Más ok",
  },
  suspend: {
    title: "Felfüggesztés",
    text: "Mindenhol kiléptetjük, és nem tud újra belépni. A kulcsai és az ütemezett feladatai is leállnak. Amire előfizetett, az fut tovább, ezért azt a fizetési szolgáltatónál mondd le.",
    reason: "Mi az oka?",
    send: "Felfüggesztés",
  },
  restore: {
    title: "Felfüggesztve",
    text: "Nem tud belépni. Semmit sem töröltünk.",
    send: "Visszaengedés",
  },
  history: { title: "Előzmények", none: "Még semmi sem történt.", gone: "valaki, akinek már nincs fiókja" },
  did: { suspend: "Felfüggesztve", restore: "Visszaengedve" },
};

export const staffProblems: typeof en.staffProblems = {
  suspended: "Ezt a fiókot lezártuk. Írj nekünk, ha szerinted tévedés.",
  noReason: "Válassz egy okot.",
};
