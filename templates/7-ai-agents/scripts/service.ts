// A small service with tools, for the tests and `bun run preview`: /open for everybody, /mcp behind a login or the key
// "test-key". It keeps notes. Its login says yes by itself.
import { createHash } from "node:crypto";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });

export function service(port = 0) {
  const notes: string[] = [];
  const about = { find: "Finds notes by a word." };
  const seen: string[] = [];
  const codes = new Map<string, string>();
  const access = new Set<string>();
  const refresh = new Set<string>();

  const handler = createMcpHandler(() => {
    const mcp = new McpServer({ name: "notes", version: "1.0.0" });
    mcp.registerTool(
      "find",
      { description: about.find, inputSchema: z.object({ word: z.string() }), annotations: { readOnlyHint: true } },
      ({ word }) => text(notes.filter((note) => note.includes(word)).join("\n") || "Nothing found"),
    );
    mcp.registerTool(
      "add",
      { description: "Adds a note.", inputSchema: z.object({ note: z.string() }) },
      ({ note }) => {
        notes.push(note);
        return text("Saved");
      },
    );
    mcp.registerTool("fail", { description: "Fails.", inputSchema: z.object({}) }, () => ({
      isError: true,
      ...text("The notebook is full"),
    }));
    return mcp;
  });

  const tokens = () => {
    const token = { access_token: crypto.randomUUID(), refresh_token: crypto.randomUUID() };
    access.add(token.access_token);
    refresh.add(token.refresh_token);
    return Response.json({ ...token, token_type: "Bearer", expires_in: 3600 });
  };
  const server = Bun.serve({
    port,
    async fetch(request) {
      const url = new URL(request.url);
      const at = url.origin;
      seen.push(`${request.method} ${url.pathname}`);
      if (url.pathname === "/open") return handler.fetch(request);
      if (url.pathname === "/mcp") {
        const key = request.headers.get("authorization")?.replace("Bearer ", "") ?? "";
        if (key === "test-key" || access.has(key)) return handler.fetch(request);
        const where = `Bearer resource_metadata="${at}/.well-known/oauth-protected-resource/mcp"`;
        return new Response(null, { status: 401, headers: { "WWW-Authenticate": where } });
      }
      if (url.pathname === "/.well-known/oauth-protected-resource/mcp")
        return Response.json({ resource: `${at}/mcp`, authorization_servers: [at] });
      if (url.pathname === "/.well-known/oauth-authorization-server")
        return Response.json({
          issuer: at,
          authorization_endpoint: `${at}/authorize`,
          token_endpoint: `${at}/token`,
          registration_endpoint: `${at}/register`,
          response_types_supported: ["code"],
          grant_types_supported: ["authorization_code", "refresh_token"],
          code_challenge_methods_supported: ["S256"],
          token_endpoint_auth_methods_supported: ["none"],
          authorization_response_iss_parameter_supported: true,
        });
      if (url.pathname === "/register")
        return Response.json(
          { ...((await request.json()) as object), client_id: crypto.randomUUID() },
          { status: 201 },
        );
      if (url.pathname === "/authorize") {
        const code = crypto.randomUUID();
        codes.set(code, url.searchParams.get("code_challenge")!);
        const back = new URL(url.searchParams.get("redirect_uri")!);
        back.search = new URLSearchParams({ code, state: url.searchParams.get("state")!, iss: at }).toString();
        return Response.redirect(back.href);
      }
      if (url.pathname === "/token") {
        const form = new URLSearchParams(await request.text());
        const code = form.get("code") ?? "";
        const proof = createHash("sha256")
          .update(form.get("code_verifier") ?? "")
          .digest("base64url");
        // Each code and each refresh token works once.
        if (codes.get(code) === proof && codes.delete(code)) return tokens();
        if (refresh.delete(form.get("refresh_token") ?? "")) return tokens();
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      }
      return new Response(null, { status: 404 });
    },
  });
  return {
    url: `http://localhost:${server.port}`,
    notes,
    about,
    seen,
    /** As after an hour. `all` also ends the login itself. */
    expire: (all = false) => {
      access.clear();
      if (all) refresh.clear();
    },
    stop: () => server.stop(true),
  };
}
