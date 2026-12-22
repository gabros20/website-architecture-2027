// A kezdőlap szövegei.
import type en from "./en.home.ts";

export default {
  "home.title": "Az új projekted",
  "home.description": "Egy mondat arról, mire való ez az oldal és kinek szól. A keresők ezt mutatják.",
  "home.lead": "Írd le egy mondatban, mit tehet itt a látogató.",
} satisfies Record<keyof typeof en, string>;
