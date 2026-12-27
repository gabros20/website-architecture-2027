// Only for tests: a provider of voices, as far as we use it. It makes no sound and opens no microphone.
interface Event {
  type: string;
  [more: string]: unknown;
}

export function fakeLine(key: string) {
  const sockets = new Map<string, Bun.ServerWebSocket<{ id: string }>>();
  let count = 0;
  const phone = {
    url: "",
    /** What each call began with. */
    opened: [] as { id: string; offer: string; session: Record<string, unknown> }[],
    /** What we told the voice. */
    sent: [] as (Event & { id: string })[],
    hungUp: [] as string[],
    /** How often somebody began to listen. */
    listened: 0,
    isDead: false,
    /** Gives the answer to an offer. */
    answer: (offer: string): Promise<string> | string => `answer to ${offer}`,
    /** The provider tells us something. */
    tell: (id: string, event: Event) => sockets.get(id)?.send(JSON.stringify(event)),
    /** The caller says something, and the voice asks for a tool. */
    asks(id: string, tool: string, input: object, said = "", more: object[] = []) {
      const call = { type: "function_call", status: "completed", name: tool, call_id: `f${++count}` };
      phone.tell(id, { type: "input_audio_buffer.speech_started" });
      phone.tell(id, { type: "input_audio_buffer.speech_stopped" });
      phone.tell(id, { type: "input_audio_buffer.committed" });
      phone.tell(id, { type: "response.created" });
      phone.ends(id, [...more, { ...call, arguments: JSON.stringify(input) }]);
      // It comes a little later, as in real life.
      const type = "conversation.item.input_audio_transcription.completed";
      setTimeout(() => phone.tell(id, { type, transcript: said, usage: { type: "duration", seconds: 10 } }), 30);
    },
    /** The voice has finished an answer. */
    ends(id: string, output: object[] = [{ type: "message" }]) {
      const usage = {
        input_tokens: 1_000,
        output_tokens: 500,
        input_token_details: { audio_tokens: 1_000, cached_tokens: 0 },
        output_token_details: { audio_tokens: 500 },
      };
      phone.tell(id, { type: "response.done", response: { status: "completed", output, usage } });
    },
    /** The caller hangs up, or the network breaks. */
    drop: (id: string) => sockets.get(id)?.close(),
    gone: new Set<string>(),
    isHeard: (id: string) => sockets.has(id),
    /** Texts that the voice got: results of tools, and news. */
    texts: () =>
      phone.sent.flatMap(({ type, item }) => {
        const { output, content } = (item ?? {}) as { output?: string; content?: { text: string }[] };
        return type === "conversation.item.create" ? [output ?? content?.[0]?.text ?? ""] : [];
      }),
    stop: () => server.stop(true),
  };
  const server = Bun.serve<{ id: string }>({
    port: 0,
    async fetch(request, self) {
      const { pathname, searchParams } = new URL(request.url);
      if (request.headers.get("authorization") !== `Bearer ${key}`) return new Response("No key", { status: 401 });
      if (phone.isDead) return new Response("Away", { status: 503 });
      const id = searchParams.get("call_id");
      if (id !== null) {
        if (phone.gone.has(id)) return new Response("No such call", { status: 404 });
        return self.upgrade(request, { data: { id } }) ? undefined : new Response(null, { status: 400 });
      }
      const hangUp = /\/calls\/([\w-]+)\/hangup$/.exec(pathname)?.[1];
      if (hangUp) {
        phone.hungUp.push(hangUp);
        phone.gone.add(hangUp);
        sockets.get(hangUp)?.close();
        return new Response(null, { status: 200 });
      }
      const form = await request.formData();
      const made = `rtc_${++count}`;
      const offer = form.get("sdp") as string;
      const session = JSON.parse(form.get("session") as string) as Record<string, unknown>;
      phone.opened.push({ id: made, offer, session });
      const headers = { Location: `/v1/realtime/calls/${made}` };
      return new Response(await phone.answer(offer), { status: 201, headers });
    },
    websocket: {
      open(socket) {
        phone.listened++;
        sockets.set(socket.data.id, socket);
      },
      message: (socket, text) => void phone.sent.push({ ...(JSON.parse(String(text)) as Event), id: socket.data.id }),
      close(socket) {
        if (sockets.get(socket.data.id) === socket) sockets.delete(socket.data.id);
      },
    },
  });
  phone.url = `http://localhost:${server.port}/v1`;
  return phone;
}
