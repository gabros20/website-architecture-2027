// The words of the page that explains the template, apart from the app's words so that both leave together.
import { book } from "../../lib/words/index.ts";
import { en, type DemoWords } from "./words.en.ts";

export const [useDemo, demoNow] = book<DemoWords>(en, async () => (await import("./words.hu.ts")).hu);
