// Only for tests: the Bot API of Telegram, as far as we use it.
interface Call {
  method: string;
  body: Record<string, unknown>;
}

export function fakeTelegram(token: string) {
  const bots = {
    url: "",
    sent: [] as Call[],
    /** What the next messages get instead of a yes. */
    answers: [] as Record<string, unknown>[],
    /** What people wrote, for whoever asks. */
    news: [] as { update_id: number }[],
    texts: () => bots.sent.filter(({ method }) => method === "sendMessage").map(({ body }) => String(body.text)),
    clear() {
      [bots.sent, bots.answers, bots.news] = [[], [], []];
    },
    stop: () => server.stop(true),
  };
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const [, bot, method = ""] = new URL(request.url).pathname.replace(/^\/file/, "").split("/");
      if (bot !== `bot${token}`) return Response.json({ ok: false, error_code: 401, description: "Unauthorized" });
      if (method === "voices") return new Response("the sound of a voice");
      const isJson = request.headers.get("content-type")?.includes("json");
      const body = isJson
        ? ((await request.json()) as Call["body"])
        : Object.fromEntries((await request.formData()).entries());
      if (method === "getUpdates") {
        const fresh = bots.news.filter((one) => one.update_id >= Number(body.offset));
        if (!fresh.length) await Bun.sleep(20);
        return Response.json({ ok: true, result: fresh });
      }
      if (method === "getFile") return Response.json({ ok: true, result: { file_path: "voices/1.oga" } });
      bots.sent.push({ method, body });
      const answer = method === "sendMessage" || method === "sendDocument" ? bots.answers.shift() : undefined;
      return Response.json(answer ?? { ok: true, result: { message_id: bots.sent.length } });
    },
  });
  bots.url = server.url.href.replace(/\/$/, "");
  return bots;
}

let update = 1000;
export const message = (text: string | undefined, from = 42, more: object = {}) => ({
  update_id: ++update,
  message: { message_id: update, from: { id: from }, chat: { id: from, type: "private" }, text, ...more },
});
export const press = (data: string, from = 42) => ({
  update_id: ++update,
  callback_query: { id: "a press", from: { id: from }, data, message: { message_id: 7 } },
});
