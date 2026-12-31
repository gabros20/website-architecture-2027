// The mails about a purchase. Anybody can type any address into the form for withdrawing, so a mail about a number that
// we don't know says nothing that somebody typed.
import { selling as en } from "./selling.en.ts";
import { selling as hu } from "./selling.hu.ts"; // hungarian

interface Bought {
  title: string;
  number: string;
  /** For whoever bought without an account, or as a gift. */
  open: string | null;
  gift: boolean;
  withdraw: string;
  days: number;
}
interface Withdrawn {
  number: string;
  time: string;
  byItself: boolean;
  /** Undefined: we don't know the number. */
  title: string | undefined;
  name: string;
}
const titles = (products: Record<string, { title: string }>): Record<string, string> =>
  Object.fromEntries(Object.entries(products).map(([name, { title }]) => [name, title]));
const lines = (...parts: (string | null | false | undefined)[]) => parts.filter((part) => !!part).join("\n\n");

const english = {
  titles: titles(en.products),
  bought: ({ title, number, open, gift, withdraw, days }: Bought) => ({
    subject: `Thank you: ${title}`,
    text: lines(
      `We've got your payment. You bought: ${title}\nNumber: ${number}`,
      open && (gift ? `Pass this link on to whoever gets it:\n${open}` : `Put it into your account:\n${open}`),
      `Changed your mind? You can withdraw within ${days} days, without a reason:\n${withdraw}`,
      "The receipt comes from Stripe.",
    ),
  }),
  withdrawn: ({ number, time, byItself, title, name }: Withdrawn) => ({
    subject: `Your withdrawal: ${number}`,
    text: lines(
      `This confirms that we received a withdrawal from the contract with the number ${number} on ${time}.`,
      title && `${title}\n${name}`.trim(),
      byItself
        ? "The money goes back the way you paid. Most banks need five to ten days."
        : "We'll look at it and write to you.",
    ),
  }),
};

export const sellingMails = {
  en: english,
  // hungarian:start
  hu: {
    titles: titles(hu.products),
    bought: ({ title, number, open, gift, withdraw, days }) => ({
      subject: `Köszönjük: ${title}`,
      text: lines(
        `Megérkezett a fizetésed. Ezt vetted: ${title}\nAzonosító: ${number}`,
        open &&
          (gift ? `Ezt a linket add tovább annak, akinek szánod:\n${open}` : `Itt teheted be a fiókodba:\n${open}`),
        `Meggondoltad magad? ${days} napon belül indoklás nélkül elállhatsz a szerződéstől:\n${withdraw}`,
        "A bizonylatot a Stripe küldi.",
      ),
    }),
    withdrawn: ({ number, time, byItself, title, name }) => ({
      subject: `Elállás: ${number}`,
      text: lines(
        `Visszaigazoljuk, hogy megkaptuk az elállásodat a ${number} azonosítójú szerződéstől. Időpont: ${time}.`,
        title && `${title}\n${name}`.trim(),
        byItself
          ? "A pénzt ugyanoda küldjük vissza, ahonnan fizettél. A legtöbb banknál ez öt–tíz nap."
          : "Megnézzük, és írunk neked.",
      ),
    }),
  } satisfies typeof english,
  // hungarian:end
};
