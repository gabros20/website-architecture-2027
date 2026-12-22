import * as z from "zod/mini";

// Zod Mini: the same schemas as Zod with checks as functions, 15 KB less in the browser. It has no built-in
// messages, so give every check that a person can see its own text.
// Zod speeds itself up with generated code, which the security policy forbids. Firefox reports even the attempt.
// That has to be off before the first schema exists, so import z from this file everywhere.
z.config({ jitless: true });

/** The value to use when the input is missing or wrong: fallback(z.string(), ""). */
export const fallback = z.catch;

export { z };
