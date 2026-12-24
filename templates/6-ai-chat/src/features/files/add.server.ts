import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { embedder } from "../../server/embed.server.ts";
import type { Problem } from "../../words/index.ts";
import { MOST } from "./kinds.ts";
import { readMeanings } from "./meaning.server.ts";
import { addFile } from "./store.server.ts";

const New = z.object({
  id: z.uuid(),
  name: z.string().check(z.maxLength(500)),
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
    await addFile(db, userId, body.data);
  } catch (error) {
    if (error instanceof Expected) return problem(error.code, 400);
    throw error;
  }
  const model = embedder();
  if (model) {
    const work = readMeanings(db, userId, model).catch((error: unknown) => console.error(error));
    // Vercel stops a function after its answer, unless it is told to wait.
    (request as { waitUntil?: (promise: Promise<unknown>) => void }).waitUntil?.(work);
  }
  return Response.json({ id: body.data.id });
}
