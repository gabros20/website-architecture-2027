/** What the window says, by the language of the page. A new language is a new entry in `all`. */
const en = {
  title: "Ask us",
  ai: "An AI answers here, from the pages of this site. It can be wrong.",
  hint: "Your question",
  send: "Send",
  stop: "Stop",
  close: "Close",
  again: "Delete and start over",
  you: "You asked",
  thinks: "Looking for it",
  reads: "Reading {page}",
  limit: "That's all for today. The pages of this site are still here.",
  away: "Nobody answers right now. Try again in a moment.",
  refused: "I can't answer that. Ask in another way.",
  stopped: "Stopped.",
};
export type Words = typeof en;
const all: Record<string, Words> = { en };
// hungarian:start
all.hu = {
  title: "Kérdezz tőlünk",
  ai: "Itt egy AI válaszol, az oldalaink alapján. Tévedhet is.",
  hint: "A kérdésed",
  send: "Küldés",
  stop: "Leállítás",
  close: "Bezárás",
  again: "Törlés és újrakezdés",
  you: "Ezt kérdezted",
  thinks: "Utánanéz",
  reads: "Ezt olvassa: {page}",
  limit: "Mára ennyi volt. Az oldalaink viszont itt vannak.",
  away: "Most senki sem válaszol. Próbáld meg egy kicsit később.",
  refused: "Erre nem tudok válaszolni. Kérdezd meg máshogy.",
  stopped: "Leállítva.",
};
// hungarian:end
export const wordsFor = (lang: string): Words => all[lang.slice(0, 2).toLowerCase()] ?? en;
