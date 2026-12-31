// The mails about a booking. A guest gets nothing that somebody typed, or anybody could write to strangers through us.
import { brand } from "../lib/brand.ts";
import { booking as en } from "./booking.en.ts";
import { booking as hu } from "./booking.hu.ts"; // hungarian

interface Facts {
  title: string;
  time: string;
  link: string;
  /** To you, about a question: when your answer has to come. */
  until: string;
  /** Another time than before. */
  isMoved: boolean;
}
type Guest = Omit<Facts, "until">;
type Reminder = Pick<Facts, "title" | "time" | "link">;
const titles = (offers: Record<string, { title: string }>): Record<string, string> =>
  Object.fromEntries(Object.entries(offers).map(([name, { title }]) => [name, title]));

const english = {
  offers: titles(en.offers),
  change: (link: string) => `Another time, or cancel:\n${link}`,
  reminder: ({ title, time, link }: Reminder) => ({
    subject: `Reminder: ${title}`,
    text: `${title}\n${time}\n\nCan't come? Please move or cancel it here, so somebody else gets the time:\n${link}`,
  }),
  guest: {
    booked: ({ title, time, link, isMoved }: Guest) => ({
      subject: `${isMoved ? "New time" : "Booked"}: ${title}`,
      text: `${isMoved ? "Your booking has moved." : "Your booking is confirmed."}\n\n${title}\n${time}\n\n"No" in your calendar doesn't cancel it. You can move or cancel it here:\n${link}\n\nIf you didn't book at ${brand}, somebody typed your address by mistake. Cancel it with the same link.`,
    }),
    asked: ({ title, time, link }: Guest) => ({
      subject: `We've got your request: ${title}`,
      text: `${title}\n${time}\n\nIt isn't confirmed yet. The time is kept for you, and we'll write as soon as we know.\n\nYou can move or cancel it here:\n${link}`,
    }),
    cancelled: ({ title, time }: Guest) => ({
      subject: `Cancelled: ${title}`,
      text: `This one doesn't take place:\n\n${title}\n${time}`,
    }),
  },
  owner: {
    booked: ({ title, time, isMoved }: Facts) => ({
      subject: `${isMoved ? "Moved" : "New booking"}: ${title}`,
      text: `${title}\n${time}`,
    }),
    asked: ({ title, time, until }: Facts) => ({
      subject: `Yes or no? ${title}`,
      text: `Somebody asks for this time. Say yes or no in your bookings by ${until}. After that it's free again, and we tell the guest.\n\n${title}\n${time}`,
    }),
    cancelled: ({ title, time }: Facts) => ({
      subject: `Cancelled: ${title}`,
      text: `This time is free again:\n\n${title}\n${time}`,
    }),
  },
};

export const bookingMails = {
  en: english,
  // hungarian:start
  hu: {
    offers: titles(hu.offers),
    change: (link: string) => `Módosítás vagy lemondás:\n${link}`,
    reminder: ({ title, time, link }) => ({
      subject: `Emlékeztető: ${title}`,
      text: `${title}\n${time}\n\nMégsem jó? Itt módosíthatod vagy lemondhatod, hogy másnak jusson az időpont:\n${link}`,
    }),
    guest: {
      booked: ({ title, time, link, isMoved }) => ({
        subject: `${isMoved ? "Új időpont" : "Lefoglalva"}: ${title}`,
        text: `${isMoved ? "Áthelyeztük a foglalásodat." : "Lefoglaltuk az időpontodat."}\n\n${title}\n${time}\n\nA naptárban adott „Nem” még nem lemondás. Módosítani és lemondani itt tudsz:\n${link}\n\nHa nem te foglaltál (${brand}), valaki tévedésből a te címedet írta be. Ugyanezen a linken lemondhatod.`,
      }),
      asked: ({ title, time, link }) => ({
        subject: `Megkaptuk a kérésedet: ${title}`,
        text: `${title}\n${time}\n\nEz még nem végleges. Fenntartjuk neked az időpontot, és írunk, amint biztosat tudunk.\n\nItt módosíthatod vagy lemondhatod:\n${link}`,
      }),
      cancelled: ({ title, time }) => ({
        subject: `Lemondva: ${title}`,
        text: `Ez az időpont elmarad:\n\n${title}\n${time}`,
      }),
    },
    owner: {
      booked: ({ title, time, isMoved }) => ({
        subject: `${isMoved ? "Áthelyezett foglalás" : "Új foglalás"}: ${title}`,
        text: `${title}\n${time}`,
      }),
      asked: ({ title, time, until }) => ({
        subject: `Jó lesz? ${title}`,
        text: `Valaki ezt az időpontot kéri. A foglalásaid között fogadhatod el vagy utasíthatod el. Határidő: ${until}. Utána az időpont újra szabad, és szólunk a vendégnek.\n\n${title}\n${time}`,
      }),
      cancelled: ({ title, time }) => ({
        subject: `Lemondva: ${title}`,
        text: `Ez az időpont újra szabad:\n\n${title}\n${time}`,
      }),
    },
  } satisfies typeof english,
  // hungarian:end
};
