// The page shows the code that runs, read from the files at build time. It cannot be out of date.
import card from "../catalogue/ToolCard.astro?raw";
import content from "../../content.config.ts?raw";
import button from "../plan/AddButton.tsx?raw";
import store from "../plan/plan-store.ts?raw";

/** One block of a file: from the line that starts with `from` to the next empty line. */
function block(file: string, from: string): string {
  const start = file.indexOf(from);
  if (start < 0) throw new Error(`The page quotes "${from}", which is no longer in the file`);
  const end = file.indexOf("\n\n", start);
  return file.slice(start, end < 0 ? undefined : end).trimEnd();
}

export const code = {
  schema: block(content, "const tools = defineCollection"),
  card: block(card, "<article"),
  button: block(button, "export function AddButton"),
  store: block(store, "export function changePlan"),
};

const tests = Object.values(
  import.meta.glob<string>(["/tests/**/*.spec.ts", "/src/**/*.test.ts"], {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("\n");

/** The name of a test that exists. A claim without a test stops the build. */
export function tested(name: string): string {
  if (!tests.includes(name)) throw new Error(`The page names the test "${name}", which does not exist`);
  return name;
}
