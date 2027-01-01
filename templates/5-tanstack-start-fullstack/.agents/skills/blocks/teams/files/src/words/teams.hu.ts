import type { teamProblems as enProblems, teamWords as enWords } from "./teams.en.ts";

export const teamWords: typeof enWords = {
  list: {
    title: "Csapatok",
    none: "Még nem vagy tagja egy csapatnak sem.",
    new: "Új csapat",
    name: "A csapat neve",
    create: "Csapat létrehozása",
  },
  owner: "Tulajdonos",
  member: "Tag",
  members: {
    title: "Tagok",
    you: "Te",
    makeOwner: "Legyen tulajdonos",
    makeMember: "Legyen tag",
    out: "Eltávolítás",
    ask: "Eltávolítod a csapatból?",
    no: "Maradjon",
  },
  invite: {
    title: "Meghívás",
    text: "A meghívott levélben kap egy linket. Hét napig él, és csak ezzel az e-mail-címmel lehet vele belépni.",
    email: "E-mail-cím",
    send: "Meghívó küldése",
    sent: "Elküldtük a meghívót.",
    noMail: "A meghívó levélben menne, de ez az oldal még nem tud levelet küldeni.",
  },
  invited: { title: "Meghívottak", until: "eddig él:", again: "Újraküldés", back: "Visszavonás" },
  rename: { title: "Név", name: "A csapat neve", send: "Mentés", said: "Elmentettük." },
  leave: {
    title: "Kilépés a csapatból",
    text: "Utána nem látod, ami a csapaté. Egy tulajdonos bármikor visszahívhat.",
    yes: "Kilépés",
    ask: "Kilépsz ebből a csapatból?",
    no: "Maradok",
  },
  remove: {
    title: "A csapat törlése",
    text: "Vele együtt minden törlődik, ami a csapaté, mindenkinél.",
    yes: "Törlés",
    ask: "Véglegesen törlöd?",
    no: "Maradjon",
  },
  join: {
    title: "Meghívó",
    open: "Ebbe a csapatba hívtak meg:",
    send: "Belépés a csapatba",
    in: "Már tagja vagy ennek a csapatnak:",
    go: "A csapat megnyitása",
    over: "Ezt a meghívót már felhasználták, vagy lejárt. Ha beléptél, a csapatot megtalálod a listádban. Ha nem, kérj új meghívót.",
    elsewhere:
      "Ez a meghívó nem a fiókod e-mail-címére érkezett. Lépj ki, majd lépj be vagy regisztrálj azzal a címmel, amelyre a levél jött.",
    unconfirmed:
      "Előbb erősítsd meg az e-mail-címed. A link abban a levélben van, amelyet a regisztrációkor kaptál. Utána nyisd meg újra a meghívót.",
    list: "A csapataid",
  },
};

export const teamProblems: typeof enProblems = {
  lastOwner:
    "Egy csapat nem maradhat tulajdonos nélkül. Előbb tegyél meg valaki mást tulajdonosnak, vagy töröld a csapatot.",
  teamName: "Adj nevet a csapatnak.",
  tooManyInvitations: "Mára elég meghívót küldtél. Holnap folytathatod.",
};
