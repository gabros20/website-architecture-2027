// Every word of the site in English. The other languages have the same keys: `check` fails when one is missing.
// The page that explains the template keeps its own words in features/demo/words.ts. // example
import { product } from "./product.en.ts";
import { studio } from "./studio.en.ts"; // example

export const en = {
  locale: "en-GB",
  decimal: ".",
  /** The name of this language, as the switch on the other one shows it. */
  language: "English",
  ...product,
  skip: "Skip to the content",
  nav: "Main",
  theme: "Theme",
  ...studio, // example
  notFound: {
    title: "There’s no such page",
    description: "This address doesn’t lead anywhere. Go back to the start and try again from there.",
    text: "The page has moved, or the address has a typo.",
    action: "Go to the start",
  },
};

export type Words = typeof en;
