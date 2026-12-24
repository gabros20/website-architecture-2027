import type { Words } from "./index.ts";

export const files: Words["files"] = {
  title: "Fájljaid",
  lead: "Bármelyik beszélgetésben kérdezhetsz róluk. A fájlt a böngésződ olvassa el, és csak a szövegét küldi el nekünk. A képeket és a beszkennelt oldalakat egy modell nézi meg, és leírja, mi van rajtuk. Mi nem őrizzük meg őket.",
  none: "Még nem adtál hozzá fájlt.",
  pages: (n) => `${n} oldal`,
  page: (n) => `${n}. oldal`,
  delete: (name) => `Törlés: ${name}`,
  sure: "Végleg törlöd? Amit a beszélgetések már idéztek belőle, az ott megmarad.",
  yes: "Törlés",
  no: "Megtartom",
  link: "Egy oldal címe",
  addLink: "Oldal hozzáadása",
  linkHint: "Egyszer olvassuk el az oldalt. Ha később változik, add hozzá újra.",
  from: "Forrás",
  by: "Írta",
  on: "Megjelent",
  back: "Az összes fájl",
  earlier: "Korábbi rész",
  later: "Következő rész",
};
