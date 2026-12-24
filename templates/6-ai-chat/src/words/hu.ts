import type { Words } from "./index.ts";
import { account, links, signIn } from "./account.hu.ts";
import { chat, usage } from "./chat.hu.ts";
import { files } from "./files.hu.ts";
import { footer, home } from "./home.hu.ts";

export const hu: Words = {
  intl: "hu-HU",
  home,
  footer,
  signIn,
  account,
  links,
  chat,
  usage,
  files,
  skip: "Ugrás a tartalomhoz",
  nav: {
    label: "Főmenü",
    chat: "Beszélgetés",
    files: "Fájlok",
    usage: "Felhasználás",
    account: "Fiókom",
    signIn: "Belépés",
    signOut: "Kilépés",
  },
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
    question: "Előbb írj be egy kérdést. Legfeljebb 50 000 karakter lehet.",
    noConversation: "Ez a beszélgetés már nem létezik.",
    stillAnswering: "Itt még készül egy válasz. Várd meg, vagy állítsd le előbb.",
    modelDown: "A modell nem válaszolt. Kérdezd meg újra egy kicsit később.",
    limit: "Most elérted a keretedet. A felhasználás oldalon látod, mikor nyílik meg újra.",
    fileKind:
      "Ilyen fájlt nem tudunk olvasni. A PDF, a Word, az Excel, a Markdown, a sima szöveg, a CSV, a HTML és a JSON működik.",
    fileSize: "Túl nagy ez a fájl. Legfeljebb 50 MB lehet.",
    fileLong: "Túl sok szöveg van ebben a fájlban. Vágd szét, és add hozzá részenként.",
    fileBroken: "Ezt a fájlt nem sikerült elolvasni. Lehet, hogy sérült, vagy jelszó védi.",
    fileEmpty:
      "Ebben a fájlban nincs szöveg. A beszkennelt oldal csak kép a szövegről, képet pedig még nem tudunk olvasni.",
    filesFull: "Nincs több hely a fájljaidnak. Előbb törölj néhányat.",
    noFile: "Ez a fájl már nincs meg.",
    interrupted: "Ez a válasz félbeszakadt. Kérdezd meg újra.",
    email: "Ez a cím hiányosnak tűnik. Valami ilyesmi kell: ada@example.com",
    password: "Legalább 10 karakter legyen.",
    currentPassword: "Írd be a mostani jelszavad.",
    name: "Írd be a neved.",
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
    email_not_verified: "Ezt az e-mail-címet a Google még nem erősítette meg. Inkább jelszóval hozz létre fiókot.",
  },
};
