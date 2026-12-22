import { queryOptions } from "@tanstack/react-query";
import { z } from "../../lib/zod.ts";
import { http, HttpError } from "../../lib/http.ts";

export const Session = z.object({ name: z.string() });
export type Session = z.infer<typeof Session>;

/** Who is signed in, or null. The API keeps the login in an httpOnly cookie, so no token ever touches this code. */
export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: () =>
    http(Session, "/session").catch((error: unknown) => {
      if (error instanceof HttpError && error.status === 401) return null;
      throw error;
    }),
  staleTime: 5 * 60_000,
});

export const signIn = (body: { email: string; password: string }) =>
  http(Session, "/session", { method: "POST", body });
export const signOut = () => http(z.unknown(), "/session", { method: "DELETE" });
