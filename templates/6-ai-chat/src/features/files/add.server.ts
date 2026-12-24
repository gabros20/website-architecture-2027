import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { embedder } from "../../server/embed.server.ts";
import type { Problem } from "../../words/index.ts";
import { MOST, Picture } from "./kinds.ts";
import { readMeanings } from "./meaning.server.ts";
import { addFile } from "./store.server.ts";

const New = z.object({
  id: z.uuid(),
  name: z.string().check(z.maxLength(500)),
  about: z.optional(Picture),
  pages: z.array(z.string()).check(z.minLength(1), z.maxLength(10_000)),
});

const problem = (code: Problem, status: number) => Response.json({ code }, { status });

/** POST: takes the text of a file, which the browser has read. The file itself stays with its owner. */
export async function add(db: Db, userId: string, request: Request) {
  // Without a length nobody knows how much is coming. Browsers always send it.
  const length = Number(request.headers.get("content-length") ?? Infinity);
  if (length > MOST + 100_000) return problem("fileLong", 413);
  const body = New.safeParse(await request.json().catch(() => null));
  if (!body.success) return problem("fileBroken", 400);
  try {
    const { about, ...file } = body.data;
    await addFile(db, userId, { ...file, ...(about && { about: { kind: "picture", ...about } }) });
  } catch (error) {
    if (error instanceof Expected) return problem(error.code, 400);
    throw error;
  }
  readLater(db, userId, request);
  return Response.json({ id: body.data.id });
}

/** The meanings of a new file, after the answer. Words find it at once. */
export function readLater(db: Db, userId: string, request: Request) {
  const model = embedder();
  if (!model) return;
  const work = readMeanings(db, userId, model).catch((error: unknown) => console.error(error));
  // Vercel stops a function after its answer, unless it is told to wait.
  (request as { waitUntil?: (promise: Promise<unknown>) => void }).waitUntil?.(work);
}
