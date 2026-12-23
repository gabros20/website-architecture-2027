// The page shows the code that runs, read from the files at build time. It cannot be out of date.
import http from "../../lib/http.ts?raw";
import route from "../../routes/_signed-in/loans.tsx?raw";
import api from "../loans/api.ts?raw";
import loans from "../loans/loans.ts?raw";

/** One block of a file: from the line that starts with `from` to the next empty line. */
function block(file: string, from: string): string {
  const start = file.indexOf(from);
  if (start < 0) throw new Error(`The page quotes "${from}", which is no longer in the file`);
  const end = file.indexOf("\n\n", start);
  return file.slice(start, end < 0 ? undefined : end).trimEnd();
}

export const code = {
  schema: block(loans, "export const Loan = z"),
  http: block(http, "export const createHttp"),
  route: block(route, "export const Route"),
  change: block(api, "export const takeBack"),
};
