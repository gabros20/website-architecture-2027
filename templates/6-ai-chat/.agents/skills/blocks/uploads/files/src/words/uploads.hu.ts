// The files of whoever is signed in.
import type * as en from "./uploads.en.ts";

export const uploadWords: typeof en.uploadWords = {
  title: "Fájljaid",
  add: "Fájlok hozzáadása",
  which: "JPEG, PNG, WebP vagy PDF, egyenként legfeljebb 20 MB",
  none: "Még nincs egy fájlod sem.",
  underway: "Feltöltés alatt",
  waits: "Az előtte lévőkre vár",
  stop: "Leállítás",
  again: "Próbáld újra",
  leaveOut: "Kihagyás",
  remove: { ask: "A fájl végleg törlődik.", yes: "Törlés", no: "Maradjon" },
};

export const uploadProblems: typeof en.uploadProblems = {
  uploadsFull: "Nincs több hely a fájljaidnak. Törölj néhányat, amelyikre már nincs szükséged, aztán próbáld újra.",
  uploadType: "Ilyen fájlt ide nem tölthetsz fel. Válassz JPEG, PNG, WebP vagy PDF fájlt.",
  uploadEmpty: "Ez a fájl üres.",
  uploadSize: "Ez a fájl túl nagy. Legfeljebb 20 MB lehet.",
  uploadLost: "A fájl nem érkezett meg épségben. Próbáld újra.",
};
