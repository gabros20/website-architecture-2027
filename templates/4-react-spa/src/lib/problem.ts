import { HttpError } from "./http.ts";
import type { Words } from "../words/index.ts";

/** The fields that the API refused, like those that a schema refuses: each with its codes. */
export const wrongFields = (error: unknown): Record<string, string[]> =>
  error instanceof HttpError
    ? Object.fromEntries(Object.entries(error.fields).map(([name, code]) => [name, [code]]))
    : {};

/** What to tell the visitor: the app's own words, picked by the code in the API's answer. */
export function problem(error: unknown, errors: Words["errors"]): string {
  if (!(error instanceof HttpError)) return errors.broken;
  return Object.hasOwn(errors, error.code) ? errors[error.code as keyof Words["errors"]] : errors.other;
}
