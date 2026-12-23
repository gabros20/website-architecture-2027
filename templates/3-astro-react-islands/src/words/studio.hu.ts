import type { StudioWords } from "./studio.en.ts";

export const studio: StudioWords = {
  pages: { plan: "Tervező", lending: "Tudnivalók" },
  perDay: "{price} naponta",
  add: "Hozzáadás",
  plan: {
    locale: "hu-HU",
    title: "A terved",
    days: "Napok",
    less: "Egy nappal kevesebb",
    more: "Egy nappal több",
    oneDay: "nap",
    manyDays: "nap",
    machines: "Gépek",
    weight: "Súly",
    cost: "Díj",
    clear: "Terv törlése",
  },
  form: {
    title: "Foglald le",
    name: "Név",
    email: "E-mail-cím",
    from: "Átvétel napja",
    submit: "Foglalás",
    sending: "Küldés…",
    failed: "Nem ment át. Semmit sem foglaltunk le, úgyhogy nyugodtan próbáld újra.",
    sent: "Lefoglaltuk. E-mailben megírtuk, mikor jöhetsz érte.",
    sample: "Ez csak minta, úgyhogy semmit sem küldtünk el. Éles oldalon a műhely most már látná a foglalásodat.",
    problems: {
      name: "Írd be a neved, hogy tudjuk, kinek adjuk oda.",
      email: "Ez a cím hiányosnak tűnik. Például: ada@example.com",
      noDay: "Válaszd ki, melyik nap jössz érte.",
      past: "Ez a nap már elmúlt. Válaszd a mait vagy egy későbbit.",
    },
  },
  planPage: {
    title: "Kölcsönzés tervezése",
    description: "Válaszd ki a gépeket és a napok számát, és nézd meg, mennyibe kerül és mennyit kell majd cipelned.",
    heading: "Mit szeretnél nyomtatni?",
    lead: "Válaszd ki a gépeket, és add meg, hány napra kellenek. Még indulás előtt látod, mennyibe kerül és mennyit nyom.",
    list: "A gépek és a terved",
  },
  lending: {
    title: "Így működik a kölcsönzés",
    description:
      "Foglalj le egy gépet, vedd át reggel tíztől, és az utolsó napon este hatig hozd vissza. A kauciót ekkor visszakapod.",
    heading: "Így működik a kölcsönzés",
    lead: "Bármelyik gépet hazaviheted, és napra fizetsz. Foglald le a gép oldalán, és írd meg, mikor jössz érte.",
    collect: "Átvétel",
    collectText:
      "Reggel tíztől várunk. Megmutatjuk, hogyan kell dolgozni a géppel, ez nagyjából negyedóra. Kifizeted a napokat és a kauciót, aztán segítünk berakni a kocsiba.",
    back: "Visszahozás",
    backText:
      "Az utolsó napon este hatig hozd vissza. Együtt átnézzük, és a kauciót ott helyben visszakapod. Ha úgy használtad, ahogy megmutattuk, és mégis elromlott valami, az a mi gondunk.",
    longer: "Tovább kellene?",
    longerText:
      "Írj nekünk még az utolsó nap előtt. Ha addig senki más nem foglalta le, nálad maradhat, csak a plusz napokat kell kifizetned.",
    action: "Kölcsönzés tervezése",
  },
  tool: {
    title: "Kölcsönözhető: {name}",
    description: "{note} {price} naponta, {deposit} kaució.",
    price: "Ár",
    deposit: "Kaució",
    weight: "Súly",
  },
};
