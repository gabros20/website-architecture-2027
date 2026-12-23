// Every English sentence of the app. The other languages must have the same keys: `check` fails otherwise.
// The words of the front page are in home.en.ts, of signing in and the account in account.en.ts.
import { account, signIn } from "./account.en.ts";
import { footer, home } from "./home.en.ts";
import { studio, studioProblems } from "./studio.en.ts"; // example

export const en = {
  intl: "en-GB",
  home,
  footer,
  signIn,
  account,
  ...studio, // example
  skip: "Skip to the content",
  nav: { label: "Main", account: "Account", signIn: "Sign in", signOut: "Sign out" },
  missing: {
    title: "Nothing here",
    text: "Either the page has moved or there's a typo in the address.",
    back: "Back to the start",
  },
  broken: { title: "This page didn't load", again: "Try again" },
  /** By code: the server and the login service send codes or their own English, never what a visitor reads. */
  problems: {
    failed: "That didn't work. Try again in a moment.",
    internal: "Something went wrong on our side. Try again in a moment.",
    offline: "There's no connection. Check your network and try again.",
    tooMany: "Too many tries. Wait a minute, then try again.",
    signInFirst: "Sign in first.",
    email: "This address looks incomplete. It should look like ada@example.com",
    password: "Use at least 10 characters.",
    name: "Write your name.",
    INVALID_EMAIL_OR_PASSWORD: "The email or the password isn't right.",
    INVALID_EMAIL: "That email address isn't valid.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "This email already has an account. Sign in or use another address.",
    PASSWORD_TOO_SHORT: "That password is too short.",
    PASSWORD_TOO_LONG: "That password is too long.",
    ...studioProblems, // example
  },
};
