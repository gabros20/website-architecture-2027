import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../../features/account/user.server.ts";
import { follow } from "../../../features/chat/store.server.ts";
import { talk } from "../../../features/chat/talk.server.ts";
import { sendEvents } from "../../../lib/sse.ts";
import { z } from "../../../lib/zod.ts";
import { getDb } from "../../../server/db.server.ts";

const nobody = () => Response.json({ code: "signInFirst" }, { status: 401 });

export const Route = createFileRoute("/api/chat/")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await currentUser();
        return user ? talk(await getDb(), user.id, request) : nobody();
      },
      /** ?run=… sends an answer from its beginning: after a reload, a lost connection, or on another device. */
      GET: async ({ request }) => {
        const user = await currentUser();
        if (!user) return nobody();
        const run = z.uuid().safeParse(new URL(request.url).searchParams.get("run"));
        if (!run.success) return Response.json({ code: "noConversation" }, { status: 404 });
        return sendEvents(follow(await getDb(), user.id, run.data));
      },
    },
  },
});
