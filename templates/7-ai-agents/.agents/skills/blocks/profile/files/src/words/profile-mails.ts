// What goes to the address of today when somebody asks for another one.
import { brand } from "../lib/brand.ts";

export const profileMails = {
  en: {
    move: (link: string, email: string) => ({
      subject: "Do you want to change your email address?",
      text: `Somebody asked to use another email address for your account at ${brand}:\n\n${email}\n\nIf it was you, go on here:\n\n${link}\n\nIt works for an hour. If it wasn't you, somebody is in your account: choose a new password now, and this link stops too. Nothing has changed yet.`,
    }),
  },
  // hungarian:start
  hu: {
    move: (link: string, email: string) => ({
      subject: "Lecseréled az e-mail-címed?",
      text: `Valaki másik e-mail-címet adott meg a fiókodhoz. Oldal: ${brand}\n\nAz új cím: ${email}\n\nHa te voltál, itt folytathatod:\n\n${link}\n\nEgy óráig működik. Ha nem te voltál, valaki bejutott a fiókodba: adj meg új jelszót most, és ez a link sem működik tovább. Még semmi sem változott.`,
    }),
  },
  // hungarian:end
};
