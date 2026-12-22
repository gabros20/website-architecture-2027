// English: every page but the start page, whose words are in en.home.ts. {{key}} in a page reads from here.
import home from "./en.home.ts";

export default {
  ...home,
  name: "English",
  brand: "Print studio",
  skip: "Skip to the content",
  "nav.label": "Main",
  "nav.booklet": "Plan a booklet",
  "nav.fold": "How to fold",
  theme: "Theme",
  footer: "The print studio is only sample content, so swap in your own words, data and tokens.",

  "booklet.pageTitle": "Plan a booklet | Print studio",
  "booklet.description":
    "Choose how many pages you want and see which page goes on which sheet. Print the sheets, fold them and you have a dummy.",
  "booklet.title": "Plan a booklet",
  "booklet.lead": "Choose the number of pages and you'll see which page goes on which side of which sheet.",
  "booklet.pages": "Pages",
  "booklet.open": "Turn the pages",
  "booklet.paper": "Paper",
  "booklet.a4": "A4, folds to A5",
  "booklet.a3": "A3, folds to A4",
  "booklet.sheets": "sheets of paper",
  "booklet.blank": "pages stay empty",
  "booklet.size": "is the size of a page",
  "booklet.row1": "Sheet 1 has 16 and 1 in front, 2 and 15 on the back.",
  "booklet.row2": "Sheet 2 has 14 and 3 in front, 4 and 13 on the back.",
  "booklet.row3": "Sheet 3 has 12 and 5 in front, 6 and 11 on the back.",
  "booklet.row4": "Sheet 4 has 10 and 7 in front, 8 and 9 on the back.",
  "booklet.print": "Print the sheets",
  "booklet.printHint": "Print on both sides and turn on the short edge, then fold the sheets into each other.",
  // The element fills in {these} while you use the planner.
  "booklet.sheet": "Sheet {n}",
  "booklet.front": "Sheet {n}, front",
  "booklet.back": "Sheet {n}, back",
  "booklet.side": "{name}: {left} and {right}",
  "booklet.empty": "empty",
  "booklet.cover": "The cover",
  "booklet.end": "The back",
  "booklet.spread": "Pages {left} and {right}",

  "fold.pageTitle": "How to fold a booklet | Print studio",
  "fold.description":
    "Print on both sides, fold every sheet in half, put them into each other and staple the fold. That's a booklet in four steps.",
  "fold.title": "How to fold a booklet",
  "fold.intro":
    "A booklet is a few sheets folded in the middle and tucked into each other. This works up to about 64 pages of ordinary paper, and anything thicker won't stay closed.",
  "fold.print": "Print both sides",
  "fold.printText":
    "Set your printer to print on both sides and to turn on the short edge. Print one sheet first and check that page 2 is behind page 1.",
  "fold.crease": "Fold every sheet on its own",
  "fold.creaseText":
    "Fold it in half and press the fold with the back of a spoon. A sheet folded alone lies flatter than ten folded together.",
  "fold.nest": "Put them into each other",
  "fold.nestText":
    "Sheet 1 goes outside, since it carries the cover and the last page. The others slip into it one after the other.",
  "fold.staple": "Staple the fold",
  "fold.stapleText":
    "Two staples are enough, pushed from the outside in. Open the booklet in the middle to reach the fold.",

  "lost.pageTitle": "Page not found | Print studio",
  "lost.description": "This address doesn't lead anywhere. Head back to the start and try again from there.",
  "lost.title": "Nothing printed here",
  "lost.text": "Maybe the page moved, or the address has a typo.",
  "lost.home": "Go to the start",
};
