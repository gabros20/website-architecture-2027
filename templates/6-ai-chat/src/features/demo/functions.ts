import { createServerFn } from "@tanstack/react-start";
import { code } from "./code.server.ts";

/** The code that the page quotes. */
export const explain = createServerFn().handler(() => ({ code }));
