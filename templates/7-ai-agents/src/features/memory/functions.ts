import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { accept, forget, listMemories, write } from "./store.server.ts";

const Text = z.string().check(z.trim(), z.minLength(1, "memory"), z.maxLength(500, "memory"));

export const getMemories = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => listMemories(await getDb(), context.user.id));

/** With `instead` it corrects that one. */
export const writeMemory = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ text: Text, instead: z.optional(z.uuid()) }))
  .handler(async ({ context, data }) => {
    await write(await getDb(), context.user.id, data.text, data.instead);
  });

export const acceptMemory = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.uuid())
  .handler(async ({ context, data }) => {
    await accept(await getDb(), context.user.id, data);
  });

export const forgetMemory = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.uuid())
  .handler(async ({ context, data }) => {
    await forget(await getDb(), context.user.id, data);
  });
