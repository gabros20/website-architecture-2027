import type { Words } from "./index.ts";

export const artifacts: Words["artifacts"] = {
  title: "Anyagok",
  lead: "Amit az asszisztens neked készített. Kérj tőle levelet, táblázatot, diagramot vagy egy kis weboldalt, és itt megtalálod, az összes korábbi változatával együtt.",
  none: "Itt még nincs semmi. Kérj egy diagramot valamelyik beszélgetésben.",
  kinds: { text: "Szöveg", table: "Táblázat", chart: "Diagram", page: "Oldal" },
  version: (n) => `${n}. változat`,
  versions: "Változat",
  newest: (n) => `${n}. (legújabb)`,
  open: "Megnyitás",
  show: "Megnézem itt",
  hide: "Elrejtés",
  loading: "Betöltés…",
  download: "Letöltés",
  conversation: "A beszélgetéshez",
  back: "Összes anyag",
  numbers: "Számokban",
  unknown: "ismeretlen",
  alone:
    "Ez az oldal zárt keretben fut. Semmit sem tölt be az internetről, a fiókodhoz és a többi adatodhoz pedig nem fér hozzá.",
  delete: (title) => `Törlés: ${title}`,
  sure: "Törlöd az összes változatával együtt?",
  yes: "Törlés",
  no: "Megtartom",
};
