import type { Words } from "./index.ts";

export const files: Words["files"] = {
  title: "Fájljaid",
  lead: "Bármelyik beszélgetésben kérdezhetsz róluk. A fájlt a böngésződ olvassa el, és csak a szövegét küldi el nekünk. Maga a fájl nálad marad.",
  none: "Még nem adtál hozzá fájlt.",
  pages: (n) => `${n} oldal`,
  page: (n) => `${n}. oldal`,
  delete: (name) => `Törlés: ${name}`,
  sure: "Végleg törlöd? Amit a beszélgetések már idéztek belőle, az ott megmarad.",
  yes: "Törlés",
  no: "Megtartom",
  back: "Az összes fájl",
  earlier: "Korábbi rész",
  later: "Következő rész",
};
