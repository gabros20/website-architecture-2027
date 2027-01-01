import { createFileRoute } from "@tanstack/react-router";
import { sql } from "drizzle-orm";
import { getDb } from "../../server/db.server.ts";

/** For the uptime check and the container: 200 when the app reaches its database. */
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        try {
          await (await getDb()).execute(sql`select 1`);
          return Response.json({ ok: true });
        } catch (error) {
          console.error(error);
          return Response.json({ ok: false }, { status: 503 });
        }
      },
    },
  },
});
