import type { Words } from "./index.ts";

export const skills: Words["skills"] = {
  title: "Készségek",
  lead: "Itt leírhatod, hogyan végezzen el egy-egy feladatot az asszisztens. Mindig látja, melyik készség mire való, a lépéseket pedig akkor olvassa el, amikor szükség van rájuk.",
  drafts: "Elolvasásra váró vázlatok",
  drafted: "Ezeket az asszisztens írta. Csak akkor használja őket, ha bekapcsolod.",
  strangers:
    "Mielőtt ezt megírta, az asszisztens olyan szöveget is olvasott, amelyet más is írhatott. Olvasd el minden sorát.",
  changes: "Ez az azonos nevű készség helyére lép.",
  accept: "Bekapcsolás",
  known: "Bekapcsolva",
  none: "Még nincs. Írj egyet itt lent, vagy kérd meg az asszisztenst egy beszélgetés végén, hogy csináljon belőle készséget.",
  steps: "A lépések",
  conversation: "A beszélgetéshez",
  edit: "Módosítás",
  cancel: "Mégse",
  save: "Mentés",
  delete: (name) => `${name} törlése`,
  remove: "Törlés",
  sure: "Végleg törlöd?",
  no: "Megtartom",
  download: "Letöltés",
  add: "Új készség",
  file: "SKILL.md megnyitása",
  name: "Név",
  when: "Mire való, és mikor kell használni",
  text: "Mi a teendő, lépésről lépésre",
  rights:
    "Egy készség semmire sem ad engedélyt. Az asszisztens továbbra is kérdez, mielőtt elküld vagy megváltoztat valamit. A készséghez mellékelt programok itt nem futnak.",
};
