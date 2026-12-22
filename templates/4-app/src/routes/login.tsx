import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import type { SubmitEvent } from "react";
import { z } from "../lib/zod.ts";
import { sessionQuery, signIn } from "../features/session/api.ts";
import { Field } from "../lib/Field.tsx";

export const Route = createFileRoute("/login")({
  // Only an address on this site: "//evil.example" and "https://…" fall back to the start page.
  validateSearch: z.object({
    next: z
      .string()
      .regex(/^\/(?![/\\])/)
      .optional()
      .catch(undefined),
  }),
  head: () => ({ meta: [{ title: "Sign in | Toolshed desk" }] }),
  component: Login,
});

function Login() {
  const { next } = Route.useSearch();
  const router = useRouter();
  const login = useMutation({
    mutationFn: signIn,
    onSuccess: async (session, _input, _result, { client }) => {
      client.setQueryData(sessionQuery.queryKey, session);
      await router.navigate({ href: next ?? "/" });
    },
  });

  function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const { email = "", password = "" } = Object.fromEntries(new FormData(event.currentTarget)) as Record<
      string,
      string
    >;
    login.mutate({ email, password });
  }

  return (
    <main className="login" id="main" tabIndex={-1}>
      <form className="card stack" onSubmit={send}>
        <h1>Sign in</h1>
        <Field label="Email">
          {(props) => <input className="input" name="email" type="email" autoComplete="username" required {...props} />}
        </Field>
        <Field label="Password">
          {(props) => (
            <input
              className="input"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              {...props}
            />
          )}
        </Field>
        {login.isError && (
          <p className="notice danger" role="alert">
            {login.error.message}
          </p>
        )}
        <button className="button main" disabled={login.isPending}>
          Sign in
        </button>
      </form>
    </main>
  );
}
