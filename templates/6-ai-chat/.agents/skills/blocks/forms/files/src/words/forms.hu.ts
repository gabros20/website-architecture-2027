// A kapcsolatoldal, és a beérkezett üzenetek a munkatársaknak.
export const forms = {
  contact: {
    title: "Írj nekünk",
    description: "Kérdezz bátran, e-mailben válaszolunk.",
    lead: "Kérdezz bátran, e-mailben válaszolunk.",
    name: "Neved",
    email: "E-mail-címed",
    message: "Üzeneted",
    trap: "Ezt a mezőt hagyd üresen",
    send: "Üzenet küldése",
    sent: "Megkaptuk az üzenetedet. E-mailben válaszolunk.",
    unsent: "Az üzeneted nem ért ide. Nézd át a mezőket, és pár perc múlva küldd el újra.",
  },
  inbox: {
    title: "Üzenetek",
    none: "Még senki sem írt.",
    shelf: "Lehet, hogy spam",
    shelfText: "Ezeket nem küldtük el neked e-mailben. 30 nap után törlődnek.",
    arrived: "Beérkezett",
    release: "Ez valódi üzenet",
    remove: "Törlés",
    sure: "Végleg törlöd?",
    keep: "Maradjon",
    trap: "egy rejtett mező ki volt töltve",
    elsewhere: "másik weboldalról küldték",
    links: "sok link van benne",
    flood: "túl sok üzenet jött egy órán belül",
  },
};

export const formProblems = {
  empty: "Ezt töltsd ki.",
  tooLong: "Ez túl hosszú.",
};
