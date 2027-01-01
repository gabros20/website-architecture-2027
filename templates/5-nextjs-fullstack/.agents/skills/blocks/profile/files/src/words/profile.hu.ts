import type * as en from "./profile.en.ts";

export const profileWords: typeof en.profileWords = {
  name: { title: "A neved", label: "Név", send: "Név mentése", said: "Elmentettük." },
  email: {
    title: "Az e-mail-címed",
    text: "Ezzel lépsz be, és ide jönnek a fiókodról szóló levelek.",
    label: "Új e-mail-cím",
    send: "Cím módosítása",
    said: "Küldtünk egy levelet a mostani címedre. A benne lévő linken folytathatod.",
  },
  agree: {
    title: "Lecseréled a címed?",
    text: "Ha te kérted, menj tovább. Ezután írunk az új címre, és a fiókod akkor költözik át, amikor az ottani linket megnyitod.",
    send: "Tovább",
    done: {
      title: "Most nézd meg az új postafiókod",
      text: "Küldtünk oda egy linket. Amíg nem nyitod meg, minden marad a régiben.",
    },
  },
};
