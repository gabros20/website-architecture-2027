// Magyar. A kezdőlap szövegei a hu.home.ts fájlban vannak.
import type en from "./en.ts";
import home from "./hu.home.ts";

export default {
  ...home,
  name: "Magyar",
  brand: "Nyomdaműhely",
  skip: "Ugrás a tartalomhoz",
  "nav.label": "Főmenü",
  "nav.booklet": "Tervezz füzetet",
  "nav.fold": "Hajtogatás",
  theme: "Téma",
  footer: "A nyomdaműhely csak mintatartalom, úgyhogy írd át a szövegeket, az adatokat és a tokeneket a sajátodra.",

  "booklet.pageTitle": "Tervezz füzetet | Nyomdaműhely",
  "booklet.description":
    "Add meg, hány oldalas legyen, és megnézheted, melyik oldal melyik ívre jut. Nyomtasd ki, hajtsd össze, és kész a makett.",
  "booklet.title": "Tervezz füzetet",
  "booklet.lead": "Állítsd be az oldalszámot, és látod, melyik oldal melyik ív elejére vagy hátuljára jut.",
  "booklet.pages": "Oldalszám",
  "booklet.open": "Lapozás",
  "booklet.paper": "Papír",
  "booklet.a4": "A4, összehajtva A5",
  "booklet.a3": "A3, összehajtva A4",
  "booklet.sheets": "ív papír",
  "booklet.blank": "üresen maradó oldal",
  "booklet.size": "egy oldal mérete",
  "booklet.row1": "Az 1. ív elején a 16. és az 1., a hátulján a 2. és a 15. oldal van.",
  "booklet.row2": "A 2. ív elején a 14. és a 3., a hátulján a 4. és a 13. oldal van.",
  "booklet.row3": "A 3. ív elején a 12. és az 5., a hátulján a 6. és a 11. oldal van.",
  "booklet.row4": "A 4. ív elején a 10. és a 7., a hátulján a 8. és a 9. oldal van.",
  "booklet.print": "Ívek nyomtatása",
  "booklet.printHint": "Nyomtass kétoldalasan, rövid él menti fordítással, aztán rakd egymásba a behajtott íveket.",
  "booklet.sheet": "{n}. ív",
  "booklet.front": "{n}. ív eleje",
  "booklet.back": "{n}. ív hátulja",
  "booklet.side": "{name}: {left} és {right}",
  "booklet.empty": "üres",
  "booklet.cover": "Borító",
  "booklet.end": "Hátlap",
  "booklet.spread": "{left}. és {right}. oldal",

  "fold.pageTitle": "Így hajtogass füzetet | Nyomdaműhely",
  "fold.description":
    "Nyomtass kétoldalasan, hajtsd félbe az íveket, rakd őket egymásba, és tűzd össze a hajtásnál. Négy lépés, és kész a füzet.",
  "fold.title": "Így hajtogass füzetet",
  "fold.intro":
    "A füzet néhány középen félbehajtott, egymásba rakott ív. Sima papírból nagyjából 64 oldalig működik, ennél vastagabban már nem marad csukva.",
  "fold.print": "Nyomtass mindkét oldalra",
  "fold.printText":
    "Állítsd a nyomtatót kétoldalas nyomtatásra, rövid él menti fordítással. Először csak egy ívet nyomtass ki, és nézd meg, hogy a 2. oldal tényleg az 1. mögött van-e.",
  "fold.crease": "Egyenként hajtsd az íveket",
  "fold.creaseText":
    "Hajtsd félbe az ívet, és simítsd le a hajtást egy kanál hátuljával. Az egyenként hajtott ív laposabb lesz, mint a tízesével hajtott.",
  "fold.nest": "Rakd őket egymásba",
  "fold.nestText": "Az 1. ív van kívül, mert ezen van a borító és az utolsó oldal. A többit sorban belecsúsztatod.",
  "fold.staple": "Tűzd össze a hajtásnál",
  "fold.stapleText": "Két kapocs elég, kívülről befelé. Ha a füzetet középen nyitod ki, hozzáférsz a hajtáshoz.",

  "lost.pageTitle": "Nincs ilyen oldal | Nyomdaműhely",
  "lost.description": "Ez a cím nem vezet sehova. Menj vissza a kezdőlapra, és indulj el onnan újra.",
  "lost.title": "Ide nem nyomtattunk semmit",
  "lost.text": "Lehet, hogy az oldal elköltözött, vagy elírás van a címben.",
  "lost.home": "Vissza a kezdőlapra",
} satisfies Record<keyof typeof en, string>;
