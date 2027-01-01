import type { CallToolResult } from "@ai-sdk/mcp";
import type { Db } from "../../server/db.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { z } from "../../lib/zod.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { reach, SignIn } from "./client.server.ts";
import { mustSignIn, toolsThatAreOn } from "./store.server.ts";

/** The tools of the services that this person connected and switched on. */
export async function connectedTools(db: Db, userId: string): Promise<Record<string, Tool>> {
  const on = await toolsThatAreOn(db, userId);
  return Object.fromEntries(
    on.map(({ connection, tool: { call, name, about, input, mode } }) => [
      call,
      tool({
        about,
        schema: input,
        input: z.record(z.string(), z.unknown()),
        // What the person chose. What the service says about itself counts for nothing.
        risk: mode === "read" ? "read" : "confirm",
        sends: mode !== "read" || ((given, said) => leaves(new URL(connection.url).hostname, given, said)),
        // It may hold what only this person can see, next to what a stranger wrote into it.
        gives: ["strangers", "private"],
        run: async (given, { signal }) => {
          // An answer can take half an hour. Meanwhile the person may have said no, or signed in again.
          const now = (await toolsThatAreOn(db, userId)).find((one) => one.tool.call === call);
          if (now?.tool.mode !== mode || now.connection.id !== connection.id)
            throw new Refused("The person has just changed what this tool may do. Go on without it.");
          const { connection: open } = now;
          if (open.status !== "ready") throw signInAgain(open.name);
          try {
            const run = { name, arguments: given, options: { signal } };
            const result = await reach(db, open, signal, (client) => client.callTool(run));
            const text = textOf(result);
            if (result.isError) throw new Refused(text || "It didn't work");
            return text;
          } catch (error) {
            if (!(error instanceof SignIn)) throw error;
            await mustSignIn(db, open.id);
            throw signInAgain(open.name);
          }
        },
      }),
    ]),
  );
}

/** An address in a text, also one without its https. */
const ADDRESS = /(?:[a-z][a-z\d+.-]*:)?\/\/[^\s"'<>\\]+|(?:[\w-]+\.)+[a-z]{2,}[/?#][^\s"'<>\\]*/gi;

/** A tool that only reads can still open an address, and an address can carry words away. One that the person wrote
 * carries nothing they didn't put there, and the pages of the service itself tell it nothing new. */
function leaves(service: string, given: unknown, said: string) {
  const own = service.replace(/^(mcp|api)\.(?=.*\.)/, "");
  return (JSON.stringify(given).match(ADDRESS) ?? []).some((address) => {
    const host = URL.parse(address.replace(/^([a-z][a-z\d+.-]*:)?(\/\/)?/i, "https://"))?.hostname;
    return host !== own && !host?.endsWith(`.${own}`) && !said.includes(address);
  });
}

const signInAgain = (name: string) =>
  new Refused(`The person has to sign in to ${name} again, on the page "Connections" of this site.`);

function textOf({ content, structuredContent }: CallToolResult) {
  const parts = Array.isArray(content)
    ? (content as { type: string; text?: string; resource?: { text?: string } }[])
    : [];
  const texts = parts.map((part) => part.text ?? part.resource?.text ?? `[${part.type}, which you can't see]`);
  return texts.join("\n\n") || (structuredContent == null ? "" : JSON.stringify(structuredContent));
}
