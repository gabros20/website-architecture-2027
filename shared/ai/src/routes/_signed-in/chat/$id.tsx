import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { Chat } from "../../../features/chat/Chat.tsx";
import { getThread, removeThread } from "../../../features/chat/functions.ts";
import { useChange } from "../../../lib/useChange.tsx";
import { z } from "../../../lib/zod.ts";
import { useWords } from "../../../words/index.ts";

export const Route = createFileRoute("/_signed-in/chat/$id")({
  loader: ({ params }) => {
    if (!z.uuid().safeParse(params.id).success) throw notFound();
    return getThread({ data: params.id });
  },
  // Always the newest: it may have grown on another device.
  staleTime: 0,
  gcTime: 0,
  component: Conversation,
});

function Conversation() {
  const { id } = Route.useParams();
  const { thread, opinions, models, voice, speech } = Route.useLoaderData();
  const router = useRouter();
  const t = useWords().chat;
  const [sure, setSure] = useState(false);
  const { change, off, wrong } = useChange();
  const refresh = useCallback(
    () => void router.invalidate({ filter: (r) => r.routeId === "/_signed-in/chat" }),
    [router],
  );

  const remove = () =>
    change(async () => {
      await removeThread({ data: id });
      await router.navigate({ to: "/chat" });
    });
  return (
    <div className="stack conversation">
      {thread && (
        <p className="cluster small options">
          {sure ? (
            <>
              {t.sure}
              <button className="button" disabled={off} onClick={() => void remove()}>
                {t.yes}
              </button>
              <button className="button quiet" onClick={() => setSure(false)}>
                {t.no}
              </button>
            </>
          ) : (
            <button className="button quiet" onClick={() => setSure(true)}>
              {t.delete}
            </button>
          )}
        </p>
      )}
      {wrong}
      <Chat
        key={id}
        id={id}
        saved={thread?.turns ?? []}
        opinions={opinions}
        models={models}
        model={thread?.model}
        voice={voice}
        speech={speech}
        onEnd={refresh}
      />
    </div>
  );
}
