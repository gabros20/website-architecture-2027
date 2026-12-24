import { createServerFn } from "@tanstack/react-start";
import { SECONDS } from "../runs/store.server.ts";
import { code } from "./code.server.ts";

/** The code that the page quotes, and after how many seconds another server takes over. */
export const explain = createServerFn().handler(() => ({ code, over: SECONDS }));
