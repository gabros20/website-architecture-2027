// What the site sends by mail. Plain text, so nothing in it can hide where a link leads. Never put a name in: whoever
// signs up chooses it, and could write to strangers through us.
import { brand } from "../lib/brand.ts";

export const mails = {
  en: {
    confirm: (link: string) => ({
      subject: "Confirm your email address",
      text: `Open this link to confirm this address for your account at ${brand}:\n\n${link}\n\nIt works for an hour. If you don't know this account, ignore this mail and nothing will happen.`,
    }),
    known: (link: string) => ({
      subject: "You already have an account",
      text: `Somebody tried to sign up at ${brand} with your address, but it has an account already.\n\nIf it was you, just sign in. If you've lost your password, choose a new one here:\n\n${link}\n\nIf it wasn't you, you don't have to do anything.`,
    }),
    reset: (link: string) => ({
      subject: "Choose a new password",
      text: `Open this link to choose a new password for ${brand}:\n\n${link}\n\nIt works once, within an hour. If you didn't ask for it, ignore this mail and your password stays as it is.`,
    }),
  },
  // hungarian:start
  hu: {
    confirm: (link: string) => ({
      subject: "Erősítsd meg az e-mail-címed",
      text: `Ezen a linken erősítheted meg a fiókodhoz megadott címet. Oldal: ${brand}\n\n${link}\n\nEgy óráig működik. Ha nem ismered ezt a fiókot, hagyd figyelmen kívül ezt a levelet, és nem történik semmi.`,
    }),
    known: (link: string) => ({
      subject: "Már van fiókod",
      text: `Valaki a te címeddel próbált regisztrálni, de ehhez a címhez már tartozik fiók. Oldal: ${brand}\n\nHa te voltál, csak lépj be. Ha elfelejtetted a jelszavad, itt adhatsz meg újat:\n\n${link}\n\nHa nem te voltál, nincs vele teendőd.`,
    }),
    reset: (link: string) => ({
      subject: "Adj meg új jelszót",
      text: `Ezen a linken adhatsz meg új jelszót. Oldal: ${brand}\n\n${link}\n\nEgyszer használható, egy órán belül. Ha nem te kérted, hagyd figyelmen kívül ezt a levelet, és marad a régi jelszavad.`,
    }),
  },
  // hungarian:end
};
