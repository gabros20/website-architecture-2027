import type en from "./product.en.ts";

export default {
  brand: "Az új projekted",
  footer: "A neved, egy cím és a kötelező linkek.",
  "nav.start": "Kezdőlap",
} satisfies Record<keyof typeof en, string>;
