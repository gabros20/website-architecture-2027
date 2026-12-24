/** Bun closes a connection that is quiet for ten seconds, and proxies do it after a minute. */
export const BEAT = 5_000;

/** Sends a list that is still growing, one JSON line at a time. The browser may leave: nothing here stops because of it. */
export function sendEvents(source: AsyncIterable<unknown>, every = BEAT) {
  const text = new TextEncoder();
  let beat: ReturnType<typeof setInterval>;
  let gone = false;
  const body = new ReadableStream<Uint8Array>({
    start(out) {
      const say = (line: string) => !gone && out.enqueue(text.encode(`${line}\n\n`));
      beat = setInterval(() => say(":"), every);
      void (async () => {
        try {
          for await (const event of source) {
            if (gone) return;
            say(`data: ${JSON.stringify(event)}`);
          }
        } catch (error) {
          console.error(error);
        } finally {
          clearInterval(beat);
          if (!gone) out.close();
        }
      })();
    },
    cancel() {
      gone = true;
      clearInterval(beat);
    },
  });
  // no-transform: a proxy that compresses would hold the words back.
  const headers = {
    "Content-Type": "text/event-stream",
    "Cache-Control": "private, no-store, no-transform",
    "X-Accel-Buffering": "no",
  };
  return new Response(body, { headers });
}

/** Reads what sendEvents sends. */
export async function* readEvents<T>(response: Response): AsyncGenerator<T> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      const lines = (rest + value).split("\n\n");
      rest = lines.pop()!;
      for (const line of lines) if (line.startsWith("data: ")) yield JSON.parse(line.slice(6)) as T;
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

/** A list that one side fills and the other reads. */
export function channel<T>() {
  const waiting: T[] = [];
  let wake: (() => void) | undefined;
  let closed = false;
  return {
    push(item: T) {
      waiting.push(item);
      wake?.();
    },
    close() {
      closed = true;
      wake?.();
    },
    async *[Symbol.asyncIterator]() {
      for (;;) {
        while (waiting.length) yield waiting.shift()!;
        if (closed) return;
        await new Promise<void>((done) => (wake = done));
      }
    },
  };
}
