import en from "zod/v4/locales/en.js";
import { z } from "./zod.ts";

// The small Zod says "Invalid input" to everything until it gets its sentences. Here they are the answer to a program
// or to whoever writes an agent, so they have to say what is wrong.
z.config(en());

export const whatIsWrong = (error: z.core.$ZodError) => z.prettifyError(error);
