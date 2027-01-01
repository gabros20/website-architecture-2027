import type { Words } from "./index.ts";
import { account, links, signIn } from "./account.hu.ts";
import { footer, home } from "./home.hu.ts";
import { studio, studioProblems } from "./studio.hu.ts"; // example

export const hu: Words = {
  intl: "hu-HU",
  home,
  footer,
  signIn,
  account,
  links,
  ...studio, // example
  skip: "Ugrás a tartalomhoz",
  loading: "Betöltés",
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
    changed: "Ez időközben megváltozott. Az oldal már a mostani állapotot mutatja.",
    signInFirst: "Előbb lépj be.",
    email: "Ez a cím hiányosnak tűnik. Valami ilyesmi kell: ada@example.com",
    password: "Legalább 10 karakter legyen.",
    currentPassword: "Írd be a mostani jelszavad.",
    name: "Írd be a neved.",
    longName: "Legfeljebb 100 karakter lehet.",
    INVALID_EMAIL_OR_PASSWORD: "Nem jó az e-mail-cím vagy a jelszó.",
    INVALID_EMAIL: "Ez nem érvényes e-mail-cím.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Ezzel az e-mail-címmel már van fiók. Lépj be, vagy adj meg másik címet.",
    PASSWORD_TOO_SHORT: "Túl rövid a jelszó.",
    PASSWORD_TOO_LONG: "Túl hosszú a jelszó.",
    INVALID_PASSWORD: "Nem jó ez a jelszó.",
    INVALID_TOKEN: "Ezt a linket már használták, vagy lejárt. Kérj újat.",
    TOKEN_EXPIRED: "Ez a link lejárt. Lépj be, és küldünk újat.",
    EMAIL_NOT_VERIFIED: "Előbb erősítsd meg a címed. Most küldtünk hozzá egy új linket.",
    SESSION_EXPIRED: "Ehhez előbb lépj ki, majd vissza. Utána öt perced van rá.",
    access_denied: "Belépés nélkül jöttél vissza a Google-tól.",
    account_not_linked:
      "Ezzel az e-mail-címmel már van fiók, de még senki sem erősítette meg. Lépj be a jelszavával, vagy kérj újat.",
    signUpClosed: "Itt csak bizonyos címekkel lehet fiókot nyitni. Kérdezd meg az oldal üzemeltetőit.",
    email_not_verified: "Ezt az e-mail-címet a Google még nem erősítette meg. Inkább jelszóval hozz létre fiókot.",
    ...studioProblems, // example
  },
};
