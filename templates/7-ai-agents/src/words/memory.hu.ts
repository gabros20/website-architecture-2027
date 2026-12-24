import type { Words } from "./index.ts";

export const memory: Words["memory"] = {
  title: "Memória",
  lead: "Amit az asszisztens minden beszélgetésben tud rólad. Itt kijavíthatod vagy törölheted.",
  suggestions: "Megjegyezzem?",
  guessed: "Ezekre az asszisztens a beszélgetéseitekből következtetett. Csak akkor használja őket, ha jóváhagyod.",
  accept: "Igen, jegyezd meg",
  dismiss: "Nem",
  known: "Amire emlékszik",
  none: "Még semmi. Mesélj magadról az asszisztensnek, vagy írd le itt lent.",
  quote: (words) => `Ezt írtad: „${words}”`,
  conversation: "A beszélgetéshez",
  own: "Ezt te írtad fel.",
  edit: "Módosítás",
  save: "Mentés",
  cancel: "Mégse",
  forget: "Törlés",
  text: "Egy mondat rólad",
  add: "Megjegyzés",
  gone: "Amit törölsz, azt az asszisztens a korábbi beszélgetésekben sem látja többé az emlékei között. Amit ott egymásnak írtatok, az megmarad, amíg nem törlöd a beszélgetést. Azzal együtt az is eltűnik, amit az asszisztens belőle tanult.",
};
