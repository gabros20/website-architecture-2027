import type { Words } from "./index.ts";
import { account, signIn } from "./account.hu.ts";
import { footer, home } from "./home.hu.ts";
import { studio, studioProblems } from "./studio.hu.ts"; // example

export const hu: Words = {
  intl: "hu-HU",
  home,
  footer,
  signIn,
  account,
  ...studio, // example
  skip: "Ugrás a tartalomhoz",
  nav: { label: "Főmenü", account: "Fiókom", signIn: "Belépés", signOut: "Kilépés" },
  missing: {
    title: "Itt nincs semmi",
    text: "Vagy elköltözött az oldal, vagy elírás van a címben.",
    back: "Vissza a kezdőlapra",
  },
  broken: { title: "Ez az oldal nem töltődött be", again: "Újrapróbálás" },
  problems: {
    failed: "Ez most nem sikerült. Próbáld újra egy kicsit később.",
    internal: "Nálunk romlott el valami. Próbáld újra egy kicsit később.",
    offline: "Nincs kapcsolat. Nézd meg a hálózatot, és próbáld újra.",
    tooMany: "Túl sokszor próbálkoztál. Várj egy percet, aztán próbáld újra.",
    signInFirst: "Előbb lépj be.",
    email: "Ez a cím hiányosnak tűnik. Valami ilyesmi kell: ada@example.com",
    password: "Legalább 10 karakter legyen.",
    name: "Írd be a neved.",
    INVALID_EMAIL_OR_PASSWORD: "Nem jó az e-mail-cím vagy a jelszó.",
    INVALID_EMAIL: "Ez nem érvényes e-mail-cím.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Ezzel az e-mail-címmel már van fiók. Lépj be, vagy adj meg másik címet.",
    PASSWORD_TOO_SHORT: "Túl rövid a jelszó.",
    PASSWORD_TOO_LONG: "Túl hosszú a jelszó.",
    ...studioProblems, // example
  },
};
