import type { Words } from "./en.ts";
import { product } from "./product.hu.ts";
import { studio, studioErrors } from "./studio.hu.ts"; // example

export const hu: Words = {
  ...product,
  skip: "Ugrás a tartalomhoz",
  menu: "Főmenü",
  signOut: "Kijelentkezés",
  login: {
    title: "Bejelentkezés",
    sample:
      "Ez a példány mintaadatokkal fut. A belépési adatokat beírtuk helyetted, és semmi sem megy ki a böngésződből.",
    email: "E-mail-cím",
    password: "Jelszó",
  },
  ...studio, // example
  missing: {
    title: "Nincs ilyen oldal",
    text: "Az oldal elköltözött, vagy elírás van a címben.",
    back: "Vissza a kezdőoldalra",
  },
  failed: { title: "Ez az oldal nem töltődött be", again: "Újrapróbálás" },
  loading: "Betöltés",
  errors: {
    wrong_login: "Nem stimmel az e-mail-cím vagy a jelszó.",
    signed_out: "Előbb jelentkezz be.",
    ...studioErrors, // example
    not_found: "Nincs ilyen cím.",
    unavailable: "A szerver most nem érhető el. Próbáld újra kicsit később.",
    offline: "Nincs kapcsolat. Nézd meg a hálózatot, és próbáld újra.",
    other: "Ez a szervernek nem sikerült. Próbáld újra egy kicsit később.",
    broken: "Valami elromlott.",
  },
};
