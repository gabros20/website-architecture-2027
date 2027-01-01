// What somebody may use. The names are words of your product: a right is "course:first", something counted is "picture".
import type * as en from "./access.en.ts";

export const accessWords: typeof en.accessWords = {
  title: "Amit használhatsz",
  none: "Még semmi.",
  left: "maradt",
  forGood: "Örökre",
  until: "Eddig:",
  starts: "Ettől:",
  over: "Ami lejárt",
  spent: "Amit felhasználtál",
  names: { "course:first": "A tanfolyam", "plan:pro": "Pro", picture: "kép", answers: "kredit válaszokra" },
  from: { stripe: "Vásárlás", bought: "Vásárlás", trial: "Próbaidő", gift: "Ajándék", staff: "Tőlünk" },
  why: { refunded: "Visszafizettük", cancelled: "Lemondtad", unpaid: "Nem lett kifizetve" },
};
