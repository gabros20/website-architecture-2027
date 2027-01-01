// What goes to somebody who is invited. Neither the team nor a person is named: both are words that somebody chose, and
// this mail goes to strangers. The page behind the link says which team it is.
import { brand } from "../lib/brand.ts";

export const teamMails = {
  en: {
    invite: (link: string) => ({
      subject: `You are invited to a team at ${brand}`,
      text: `Somebody wants to work with you in a team at ${brand}. Open this link to see which one, and to join:\n\n${link}\n\nIt works for seven days, and only for an account with this email address. You can make one on the way. If you don't know what this is about, ignore this mail and nothing will happen.`,
    }),
  },
  // hungarian:start
  hu: {
    invite: (link: string) => ({
      subject: `Meghívtak egy csapatba (${brand})`,
      text: `Valaki szeretne veled egy csapatban dolgozni. Oldal: ${brand}\n\nEzen a linken megnézheted, melyik csapat az, és beléphetsz:\n\n${link}\n\nA link hét napig él, és csak ezzel az e-mail-címmel működik. Ha még nincs fiókod, útközben létrehozhatod. Ha nem tudod, miről van szó, hagyd figyelmen kívül ezt a levelet, és nem történik semmi.`,
    }),
  },
  // hungarian:end
};
