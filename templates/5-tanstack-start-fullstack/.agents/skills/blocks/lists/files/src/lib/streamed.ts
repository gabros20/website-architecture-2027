/** Sends text while it is still being made. It is made only as fast as the visitor takes it, and stops when they leave. */
export function streamed(parts: AsyncIterator<string>) {
  const bytes = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const part = await parts.next();
      if (part.done) controller.close();
      else controller.enqueue(bytes.encode(part.value));
    },
    async cancel() {
      await parts.return?.();
    },
  });
}
