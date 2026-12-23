import type { Words } from "./en.ts";
import { product } from "./product.hu.ts";
import { studio } from "./studio.hu.ts"; // example

export const hu: Words = {
  locale: "hu-HU",
  decimal: ",",
  language: "Magyar",
  ...product,
  skip: "Ugrás a tartalomhoz",
  nav: "Főmenü",
  theme: "Téma",
  ...studio, // example
  notFound: {
    title: "Nincs ilyen oldal",
    description: "Ez a cím nem vezet sehova. Menj vissza a kezdőlapra, és indulj el onnan újra.",
    text: "Az oldal elköltözött, vagy elírás van a címben.",
    action: "Vissza a kezdőlapra",
  },
};
