// The words of signing in and of the account page.
import type * as en from "./account.en.ts";

export const signIn: typeof en.signIn = {
  title: "Belépés",
  description: "Lépj be, vagy hozz létre fiókot. Egy név, egy e-mail-cím és egy jelszó kell hozzá.",
  signIn: "Belépés",
  create: "Új fiók",
  name: "Név",
  email: "E-mail-cím",
  password: "Jelszó",
  send: "Fiók létrehozása",
  haveOne: "Már van fiókom",
  isNew: "Még nincs fiókom",
  google: "Folytatás Google-fiókkal",
  forgot: "Elfelejtetted a jelszavad?",
  sent: {
    title: "Nézd meg a leveleidet",
    text: "Küldtünk egy linket. Nyisd meg, és kész a fiókod. Egy óráig működik.",
  },
};

export const account: typeof en.account = {
  title: "Fiókod",
  name: "Név",
  email: "E-mail-cím",
  change: {
    title: "Jelszó módosítása",
    current: "Mostani jelszó",
    next: "Új jelszó",
    send: "Jelszó módosítása",
    done: "Megváltozott a jelszavad. Minden más eszközön kiléptettünk.",
  },
  google: {
    title: "Google-fiókkal lépsz be",
    text: "Ennek a fióknak nincs jelszava.",
    why: "Megadhatsz egyet arra az esetre, ha a Google-t épp nem tudod használni.",
    choose: "Jelszó megadása",
  },
  leave: {
    title: "Fiók törlése",
    text: "Azonnal törli a fiókodat és mindent, ami benne van. Senki sem tudja visszahozni.",
    password: "A jelszavad",
    send: "Törlöm a fiókom",
  },
};

export const links: typeof en.links = {
  forgot: {
    title: "Elfelejtetted a jelszavad?",
    text: "Írd be a fiókod e-mail-címét, és küldünk egy linket, amelyen újat adhatsz meg.",
    email: "E-mail-cím",
    send: "Kérem a linket",
    done: {
      title: "Nézd meg a leveleidet",
      text: "Ha ehhez a címhez tartozik fiók, már úton van a link. Egy óráig működik.",
    },
  },
  newPassword: {
    title: "Adj meg új jelszót",
    password: "Új jelszó",
    send: "Jelszó mentése",
    signIn: "Belépés",
    done: { title: "Működik az új jelszavad", text: "Mindenhol máshol kiléptettünk. Lépj be az új jelszóval." },
  },
  confirm: {
    title: "Már csak egy kattintás",
    text: "Ezzel megerősíted, hogy tiéd a cím, és megnyílik a fiók, amelyhez megadták. Csak akkor kattints, ha az a fiók a tiéd.",
    send: "Megerősítem a címem",
    signIn: "Belépés",
    done: { title: "Kész is", text: "Megerősítetted a címed. Most már beléphetsz." },
  },
};
