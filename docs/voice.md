# How the pages talk

**In short:** a developer who built this shows it to another developer. Friendly, exact, a little dry. Every page exists in English and in Hungarian, and each language is written on its own, not translated.

## Who reads it

Someone about to start a project, who has to pick a stack this week. They know HTML and maybe React. They want to know three things: what this is good at, what it costs, and when to leave it alone.

## English

- Talk to one person. "You" and "we" are fine. Contractions are fine.
- Start with what the reader gets, then how it works. Drop the "how" if nobody would ask.
- Vary the length. A short sentence is good. Six in a row sound like a machine, so join the ones that belong together.
- Say why. "Your words stay in your browser, so there is nothing to leak" beats "Words are stored in the browser."
- Have an opinion where we have proof, and say where the other option wins.
- Numbers stay exact, with their date and method. Never add a number, a promise or a feature that the page did not have.
- No em or en dashes, no colon in the middle of a sentence, no "not just X but Y", no lists of three for the rhythm. No seamless, powerful, robust, effortless, blazing.
- Headings and buttons say what happens. Sentence case.

| Stiff | Better |
| --- | --- |
| Every button names an action. The action changes the data. The page draws itself again from the data. | Click a button and it changes one small piece of data. The page then redraws itself from that data, so what you see and what is stored can't drift apart. |
| Stay here as long as one page is enough. Move when you need something from this list, not before. | One page can take you surprisingly far. When you do hit a wall, it will be one of these. |
| Then start on a higher step. The weight buys something there. | If that sounds like your project, start with React. There you get something for the weight. |

## Hungarian

Read the facts of a section, close the English, then write it as you would tell it to a colleague. If you can hear the English sentence behind it, write it again.

- Tegezés, everywhere. A `fejlesztő`, never a `mérnök`.
- What is new or important stands right before the verb. No subject pronouns without a reason.
- Verbs, not nouns: „amikor megnyitod”, not „a megnyitás során”. No „kerül” + noun, no „-va/-ve van”, no „által”, no „lehetővé teszi”, no „biztosítja”.
- Link sentences with the words people use: „úgyhogy”, „viszont”, „persze”, „ilyenkor”, „innentől”.
- „…” quotes, decimal comma, no comma before a closing „és”, singular after a number, sentence case in headings. `KB` after a space.
- Buttons are nouns: „Másolás”, „Nyomtatás”. A call to action may be an imperative: „Nyisd meg a demót”.
- In English: build, deploy, commit, framework, bundle, runtime, shader, server function, code, commands, file names, product names. Suffixes: `React-komponens`, `HTML-fájl`, `API-t`, `Next.js-szel`, `commitot`.

| Translated | Written |
| --- | --- |
| Minden gomb megnevez egy műveletet. A művelet megváltoztatja az adatot. | Kattintasz, és átíródik egy kis adat. Az oldal ebből rajzolja újra magát, úgyhogy sosem mutat mást, mint amit eltárolt. |
| Maradj itt, amíg egy oldal elég. | Egy oldallal meglepően messzire lehet jutni. Ha mégis elakadsz, jó eséllyel ezek egyike lesz az oka. |
| Használjam ezt? | Neked való? |
| Ez a sablon lehetővé teszi, hogy szerver nélkül ossz meg meghívót. | A meghívó elfér a linkben, szerver sem kell hozzá. |

## The same words everywhere

| English | Hungarian |
| --- | --- |
| What can it do? | Mit tud? |
| Why this one? | Miért pont ez? |
| How does it work? | Hogyan működik? |
| What if you outgrow it? | És ha kinövöd? |
| Is it safe? | Mennyire biztonságos? |
| Is it right for you? | Neked való? |
| A good fit for / Look elsewhere for | Jó választás / Keress mást |
| Where React wins | Amiben a React jobb |
| See all the templates | Az összes sablon |
| Copy / Copied | Másolás / Kimásolva |
| Theme | Téma |
| Skip to the content | Ugrás a tartalomhoz |
| Test: … | Teszt: … (the name of the test stays English) |
| Measured on 22 December 2026 | 2026. december 22-i mérés |
| template, step (of the ladder) | sablon, fok |
| sample data, live data | mintaadat, éles adat |
| Single HTML file | Egyetlen HTML-fájl |
| Vite + vanilla TypeScript, Astro + vanilla JS, Full-stack TanStack, Full-stack Next.js | the same |
| Astro + React islands, React app | Astro + React-szigetek, React-alkalmazás |
| print studio, machine | nyomdaműhely, gép |
| invitation, booklet, sheet, page of a booklet | meghívó, füzet, ív, oldal |
| to lend, to borrow, to book, a day | kölcsönad, kölcsönöz, lefoglal, nap |

## Two languages

- The switch is a link in the header, named in the other language: „Magyar” on the English page, "English" on the Hungarian one. It leads to the same page. Nobody is redirected because of their browser's language.
- English is at `/`, Hungarian at `/hu/`, with the same paths below. `2-astro-vanilla` has both under a prefix. The single HTML file and the React app have one address, so they use `?lang=hu` and remember the choice.
- Words live in one place per template, one file or object per language, with the same keys. A missing word fails `check`.
- Dates and numbers come from `Intl` with the page's language. `<html lang>`, title, description, labels for screen readers and error messages are in that language too.
