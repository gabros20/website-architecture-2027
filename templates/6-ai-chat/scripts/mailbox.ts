/** Stands in for the mail service in browser tests: takes what the app sends, and shows it at /<address>. */
export function mailbox(port: number) {
  const mails = new Map<string, string[]>();
  return Bun.serve({
    port,
    async fetch(request) {
      if (request.method === "POST") {
        const { to, text } = (await request.json()) as { to: string; text: string };
        mails.set(to, [...(mails.get(to) ?? []), text]);
        return Response.json({ id: crypto.randomUUID() });
      }
      return Response.json(mails.get(decodeURIComponent(new URL(request.url).pathname.slice(1))) ?? []);
    },
  });
}
