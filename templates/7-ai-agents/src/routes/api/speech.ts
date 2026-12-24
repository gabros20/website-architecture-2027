import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../features/account/user.server.ts";
import { say } from "../../features/voice/say.server.ts";
import { getDb } from "../../server/db.server.ts";
import { speaker } from "../../server/speak.server.ts";

export const Route = createFileRoute("/api/speech")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await currentUser();
        if (!user) return Response.json({ code: "signInFirst" }, { status: 401 });
        return say(await getDb(), user.id, request, speaker());
      },
    },
  },
});
