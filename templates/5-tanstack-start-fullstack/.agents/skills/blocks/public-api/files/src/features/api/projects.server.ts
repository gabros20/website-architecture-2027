import type { Db } from "../../server/db.server.ts";
import { z } from "../../lib/zod.ts";
import { personOf } from "../keys/store.server.ts";
import { allow } from "../limits/store.server.ts";
import { ListSearch } from "../lists/page.server.ts";
import { createProject, projectsOf } from "../teams/projects.server.ts";

const Team = z.uuid();
const NewProject = z.object({ team: Team, name: z.string().check(z.trim(), z.minLength(1), z.maxLength(200)) });

const no = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { "cache-control": "private, no-store" } });

/** GET /api/v1/projects?team=…&after=… and POST /api/v1/projects { team, name } */
export async function answerProjects(request: Request, db: Db) {
  const needs = request.method === "GET" ? "read" : "write";
  const userId = await personOf(db, request, needs);
  if (!userId) return no(401, `This needs a valid API key that may ${needs}`);
  if (!(await allow(db, `api:${userId}`, { most: 120, seconds: 60 })))
    return no(429, "Too many requests, wait a minute");

  if (request.method === "GET") {
    const search = Object.fromEntries(new URL(request.url).searchParams);
    const team = Team.safeParse(search.team);
    if (!team.success) return no(422, "team has to be the id of a team");
    return Response.json(await projectsOf(db, userId, team.data, ListSearch.parse(search)));
  }
  const input = NewProject.safeParse(await request.json().catch(() => null));
  if (!input.success) return no(422, "Send { team, name }");
  const made = await createProject(db, userId, input.data.team, input.data.name);
  return made ? Response.json(made, { status: 201 }) : no(404, "There is no such team");
}
