// Every word of the app in English. The other languages have the same keys: `check` fails when one is missing.
import { product } from "./product.en.ts";
import { studio, studioErrors } from "./studio.en.ts"; // example

export const en = {
  ...product,
  skip: "Skip to the content",
  menu: "Main",
  signOut: "Sign out",
  login: {
    title: "Sign in",
    sample: "This copy runs on sample data. We've filled in the sign-in for you, and nothing leaves your browser.",
    email: "Email",
    password: "Password",
  },
  ...studio, // example
  missing: {
    title: "There's no such page",
    text: "The page has moved, or the address has a typo.",
    back: "Back to the start",
  },
  failed: { title: "This page didn't load", again: "Try again" },
  loading: "Loading",
  /** By the `code` of the API's answer. The server's own sentence is never shown. */
  errors: {
    wrong_login: "That email and password don't match.",
    signed_out: "Sign in first.",
    ...studioErrors, // example
    not_found: "There's no such address.",
    unavailable: "The server is away for a moment. Try again shortly.",
    offline: "There's no connection. Check your network and try again.",
    other: "The server couldn't do that. Try again in a moment.",
    broken: "Something went wrong.",
  },
};

export type Words = typeof en;
