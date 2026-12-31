import { createFileRoute } from "@tanstack/react-router";
import { wake } from "../../features/jobs/wake.server.ts";
import { answerOps } from "../../features/ops/door.server.ts";
import { getDb } from "../../server/db.server.ts";
import * as repairs from "../../server/repairs.ts";
import * as watches from "../../server/watches.ts";

const answer = async ({ request }: { request: Request }) =>
  answerOps(request, { db: await getDb(), key: process.env.OPS_KEY, repairs, watches, wake });

/** For an agent that looks after this app, see features/ops/door.server.ts. */
export const Route = createFileRoute("/api/ops")({ server: { handlers: { GET: answer, POST: answer } } });
