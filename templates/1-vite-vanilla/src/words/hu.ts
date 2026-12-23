// Magyar. A kezdőlap szövegei a home.hu.ts, a termékedé a product.hu.ts fájlban vannak.
import type en from "./en.ts";
import home from "./home.hu.ts";
import product from "./product.hu.ts";
import studio from "./studio.hu.ts"; // example

export default {
  ...product,
  ...home,
  ...studio, // example
  name: "Magyar",
  skip: "Ugrás a tartalomhoz",
  "nav.label": "Főmenü",
  theme: "Téma",

  "lost.title": "Nincs ilyen oldal",
  "lost.text": "Az oldal elköltözött, vagy elírás van a címben.",
  "lost.description": "Ez a cím nem vezet sehova. Menj vissza a kezdőlapra, és indulj el onnan újra.",
  "lost.home": "Vissza a kezdőlapra",
} satisfies Record<keyof typeof en, string>;
