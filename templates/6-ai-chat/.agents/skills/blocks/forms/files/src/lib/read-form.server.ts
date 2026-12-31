/** What a form has sent, or null when it is too big or not a form. A sender can lie about the length, so this counts. */
export async function readForm(request: Request, mostBytes = 64 * 1024) {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > mostBytes) return null;
    parts.push(part);
  }
  const headers = { "content-type": request.headers.get("content-type") ?? "" };
  const sent = await new Response(Buffer.concat(parts), { headers }).formData().catch(() => null);
  return (
    sent && Object.fromEntries([...sent].filter((field): field is [string, string] => typeof field[1] === "string"))
  );
}
