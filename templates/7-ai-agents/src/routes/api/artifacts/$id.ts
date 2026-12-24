import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../../features/account/user.server.ts";
import { locked, policy } from "../../../features/artifacts/frame.ts";
import { readArtifact } from "../../../features/artifacts/store.server.ts";
import { z } from "../../../lib/zod.ts";
import { getDb } from "../../../server/db.server.ts";

const no = () => new Response(null, { status: 404 });

/** A page that the assistant made, for the frame of the preview. */
export const Route = createFileRoute("/api/artifacts/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        // Only in the frame: a tab of its own could lead people away from here.
        const into = request.headers.get("sec-fetch-dest");
        if (into && into !== "iframe") return no();
        const user = await currentUser();
        const version = Number(new URL(request.url).searchParams.get("version"));
        if (!user || !z.uuid().safeParse(params.id).success || !Number.isInteger(version) || version < 1) return no();
        const found = await readArtifact(await getDb(), user.id, params.id, Math.min(version, 1_000_000));
        if (found?.kind !== "page") return no();
        return new Response(locked(found.content), {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Security-Policy": policy,
            "X-Frame-Options": "SAMEORIGIN",
            "Referrer-Policy": "no-referrer",
          },
        });
      },
    },
  },
});
