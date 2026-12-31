// Vásárlás, a megvett dolgok és az elállás.
import type { selling as en } from "./selling.en.ts";

export const selling: typeof en = {
  products: {
    course: { title: "A tanfolyam", description: "Az összes lecke, örökre a tiéd. Akkor kezded, amikor jólesik." },
  },
  buy: {
    which: "Hogyan szeretnél fizetni?",
    gift: "Ajándékba veszem. Kapok egy linket, amit továbbadhatok.",
    code: "Kedvezménykód, a következő oldalon vonjuk le",
    send: "Tovább a fizetéshez",
    once: "Egyszer fizetsz, a Stripe oldalán. A kártyád adatait mi nem látjuk.",
    monthly: "Magától megújul, amíg le nem mondod. Ezt bármikor megteheted a Vásárlásaid oldalon.",
    closed: "Ez most nem kapható.",
  },
  bought: {
    title: "Köszönjük!",
    notYet: "Még nincs kifizetve",
    ended: "Ez a vásárlás lezárult",
    mine: "A tiéd, már használhatod is.",
    guest: "Küldtünk egy e-mailt egy linkkel. Nyisd meg, és használhatod, amit vettél.",
    gift: "Küldtünk egy e-mailt egy linkkel. Add tovább annak, akinek az ajándékot szánod.",
    waiting:
      "A pénz még nincs itt. A banknál ez pár nap is lehet, a befizetési kód pedig addig vár, amíg be nem fizeted. Írunk, amint megjött.",
    open: "Még nem érkezett meg a fizetés. Ha most fizettél, egy perc múlva töltsd be újra az oldalt.",
  },
  open: {
    title: "Ez a tiéd",
    text: "Tedd be a fiókodba. A link egyszer használható.",
    send: "Beteszem a fiókomba",
    done: "Kész, már a fiókodban van.",
  },
  mine: { title: "Vásárlásaid", none: "Még nem vettél semmit." },
  states: {
    open: "Nincs kifizetve",
    left: "Nincs kifizetve",
    waiting: "Úton van",
    paid: "Kifizetve",
    late: "Sikertelen fizetés",
    over: "Lejárt",
  },
  renews: "Megújul:",
  ends: "Eddig tart:",
  late: "Az utolsó fizetésed nem sikerült. Adj meg másik kártyát, különben pár nap múlva megszűnik.",
  number: "Azonosító:",
  manage: "Lemondás, kártyacsere, számlák",
  withdraw: {
    title: "Elállás a szerződéstől",
    text: "14 napon belül indoklás nélkül elállhatsz. A visszaigazolást azonnal küldjük e-mailben.",
    number: "A vásárlás azonosítója a levelünkből",
    name: "Neved",
    email: "Erre az e-mail-címre küldjük a visszaigazolást",
    send: "Elállás megerősítése",
    back: "Elálltál a szerződéstől. A pénzed már úton van vissza hozzád, a visszaigazolást pedig e-mailben küldjük.",
    read: "Megkaptuk az elállásodat, a visszaigazolást e-mailben küldjük. Megnézzük, és írunk neked.",
  },
};

export const sellingProblems = {
  bought: "Ez már megvan neked. Nézd meg a Vásárlásaid oldalon.",
  notForSale: "Ez már nem kapható.",
  badCode: "Ez a kód erre nem érvényes, vagy már lejárt. Nézd meg újra, vagy hagyd üresen a mezőt.",
  opened: "Ezt a linket már felhasználta valaki, vagy hiányos.",
  notPayer:
    "A kártyát és a számlákat csak az kezelheti, aki fizetett. Lépj be azzal az e-mail-címmel, amellyel a fizetés történt, vagy írj nekünk.",
  number: "Az azonosító tizenkét betűből és számjegyből áll, például K7QX-M2PD-9FRT.",
};
