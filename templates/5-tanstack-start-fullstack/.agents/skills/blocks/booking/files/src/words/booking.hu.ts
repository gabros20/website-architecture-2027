// Időpontfoglalás, a vendég oldala, és a naptár a munkatársaknak.
import type { booking as en } from "./booking.en.ts";

export const booking: typeof en = {
  offers: {
    call: {
      title: "Telefonhívás, 30 perc",
      description: "Válassz időpontot, írd meg, miről lenne szó, és felhívunk.",
    },
  },
  things: { "person:me": "A naptáram" },
  form: {
    day: "Nap",
    clock: "Helyi idő szerint:",
    yours: "A te órád szerint:",
    none: "Most nincs szabad időpont. Nézz vissza pár nap múlva.",
    name: "Neved",
    email: "E-mail-címed",
    note: "Miről lenne szó?",
    trap: "Ezt a mezőt hagyd üresen",
    send: "Időpont lefoglalása",
    choose: "Előbb válassz időpontot.",
    booked: "Lefoglaltuk. A részleteket e-mailben küldjük, és a levélben lévő linken módosíthatod vagy lemondhatod.",
    asked: "Megkaptuk a kérésedet, addig fenntartjuk neked az időpontot. E-mailben válaszolunk.",
    unsent: "Ez nem sikerült. Nézd át a mezőket, válassz másik időpontot, vagy próbáld újra pár perc múlva.",
  },
  guest: {
    booked: "Lefoglalva",
    asked: "A válaszunkra vár",
    cancelled: "Lemondva",
    over: "Ez az időpont már elmúlt.",
    move: "Másik időpont",
    moveText: "A régi időpontod addig a tiéd, amíg az újat le nem foglaltuk.",
    moveNow: "Áthelyezés",
    cancel: "Mégsem jó?",
    cancelText: "Ha lemondod, másnak lesz szabad ez az időpont.",
    cancelNow: "Foglalás lemondása",
    again: "Új időpont foglalása",
  },
  plan: {
    title: "Foglalások",
    asked: "A válaszodra vár",
    until: "Válaszolj eddig:",
    accept: "Elfogadás",
    decline: "Elutasítás",
    ahead: "Közelgő foglalások",
    none: "Még senki sem foglalt.",
    cancel: "Lemondás",
    sure: "Biztosan lemondod?",
    closed: "Zárva",
    closedText: "Ilyenkor senki sem foglalhat. A meglévő foglalás megmarad, úgyhogy azt előbb mondd le.",
    thing: "Mit zársz le?",
    from: "Mettől",
    to: "Meddig",
    close: "Lezárás",
    open: "Újranyitás",
  },
};

export const bookingProblems = {
  changed: "Ez megváltozott, mióta megnyitottad az oldalt. Töltsd be újra, és nézd meg még egyszer.",
  sentBefore:
    "Ezt az űrlapot már elküldted. Nézd meg a leveleidet, vagy töltsd be újra az oldalt, ha másik időpontot is foglalnál.",
  over: "Ezen a foglaláson már nem lehet változtatni.",
  order: "A vége legyen később, mint az eleje.",
};
