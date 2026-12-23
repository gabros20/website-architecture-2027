// English. {{key}} in a page reads from here. home.*.ts has the words of the start page, product.*.ts those of your product.
import home from "./home.en.ts";
import product from "./product.en.ts";
import studio from "./studio.en.ts"; // example

export default {
  ...product,
  ...home,
  ...studio, // example
  name: "English",
  skip: "Skip to the content",
  "nav.label": "Main",
  theme: "Theme",

  "lost.title": "There's no such page",
  "lost.text": "The page has moved, or the address has a typo.",
  "lost.description": "This address doesn't lead anywhere. Head back to the start and try again from there.",
  "lost.home": "Go to the start",
};
