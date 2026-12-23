import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import type { SubmitEvent } from "react";
import { fallback, z } from "../lib/zod.ts";
import { home } from "../lib/home.ts";
import { usesSampleData } from "../lib/http.ts";
import { signIn, welcome } from "../features/session/api.ts";
import { Field } from "../lib/Field.tsx";
import { LanguageSwitch } from "../lib/LanguageSwitch.tsx";
import { problem } from "../lib/problem.ts";
import { useWords, wordsNow } from "../lib/words/index.ts";

export const Route = createFileRoute("/login")({
  // Only an address on this site: "//evil.example" and "https://…" fall back to the start page. So does one with a
  // space, tab or line break: browsers drop those, and "/<tab>/evil.example" is "//evil.example" too.
  validateSearch: z.object({
    next: fallback(z.optional(z.string().check(z.regex(/^\/(?!\/)[^\\\s]*$/))), undefined),
  }),
  head: () => ({ meta: [{ title: `${wordsNow().login.title} | ${wordsNow().title}` }] }),
  component: Login,
});

function Login() {
  const { next } = Route.useSearch();
  const router = useRouter();
  const words = useWords();
  const login = useMutation({
    mutationFn: signIn,
    onSuccess: async (session, _input, _result, { client }) => {
      welcome(client, session);
      await router.navigate({ href: next ?? home });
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
        <h1>{words.login.title}</h1>
        {usesSampleData && <p className="notice">{words.login.sample}</p>}
        <Field label={words.login.email}>
          {(props) => (
            <input
              className="input"
              name="email"
              type="email"
              autoComplete="username"
              required
              defaultValue={usesSampleData ? "ada@example.com" : ""}
              {...props}
            />
          )}
        </Field>
        <Field label={words.login.password}>
          {(props) => (
            <input
              className="input"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              defaultValue={usesSampleData ? "sample" : ""}
              {...props}
            />
          )}
        </Field>
        {login.isError && (
          <p className="notice danger" role="alert">
            {problem(login.error, words.errors)}
          </p>
        )}
        <button className="button main" disabled={login.isPending}>
          {words.login.title}
        </button>
        <LanguageSwitch />
      </form>
    </main>
  );
}
