// Every English sentence of the app. The other languages must have the same keys: `check` fails otherwise.
// The words of the front page are in home.en.ts, of signing in and the account in account.en.ts.
import { account, links, signIn } from "./account.en.ts";
import { chat, usage } from "./chat.en.ts";
import { files } from "./files.en.ts";
import { footer, home } from "./home.en.ts";

export const en = {
  intl: "en-GB",
  home,
  footer,
  signIn,
  account,
  links,
  chat,
  usage,
  files,
  skip: "Skip to the content",
  nav: {
    label: "Main",
    chat: "Chat",
    files: "Files",
    usage: "Usage",
    account: "Account",
    signIn: "Sign in",
    signOut: "Sign out",
  },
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
    question: "Write a question first. It can be up to 50,000 characters long.",
    noConversation: "This conversation doesn't exist any more.",
    stillAnswering: "An answer is still being written here. Wait for it or stop it first.",
    modelDown: "The model didn't answer. Ask again in a moment.",
    limit: "You've reached your limit for now. Your usage page shows when it opens again.",
    fileKind: "We can't read this kind of file. PDF, Word, Excel, Markdown, text, CSV, HTML and JSON work.",
    fileSize: "This file is too big. It can have up to 50 MB.",
    fileLong: "There's too much text in this file. Split it and add the parts.",
    fileBroken: "This file couldn't be read. It may be damaged or locked with a password.",
    fileEmpty: "There's no text in this file. A scan is only a picture of its text, and we can't read pictures yet.",
    filesFull: "You've no room for more files. Delete some first.",
    noFile: "This file doesn't exist any more.",
    interrupted: "This answer was cut off. Ask again to get a new one.",
    email: "This address looks incomplete. It should look like ada@example.com",
    password: "Use at least 10 characters.",
    currentPassword: "Write your current password.",
    name: "Write your name.",
    INVALID_EMAIL_OR_PASSWORD: "The email or the password isn't right.",
    INVALID_EMAIL: "That email address isn't valid.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "This email already has an account. Sign in or use another address.",
    PASSWORD_TOO_SHORT: "That password is too short.",
    PASSWORD_TOO_LONG: "That password is too long.",
    INVALID_PASSWORD: "That password isn't right.",
    INVALID_TOKEN: "This link has been used or is too old. Ask for a new one.",
    TOKEN_EXPIRED: "This link is too old. Sign in, and we'll send you a new one.",
    EMAIL_NOT_VERIFIED: "Confirm your address first. We've just sent you a new link.",
    SESSION_EXPIRED: "Sign out and in again first. Then you have five minutes to do this.",
    access_denied: "You came back from Google without signing in.",
    account_not_linked:
      "This email already has an account, but nobody has confirmed it. Sign in with its password, or choose a new one.",
    email_not_verified: "Google hasn't confirmed this email yet. Create an account with a password instead.",
  },
};
