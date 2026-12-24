import { Expected } from "../../lib/expected.ts";
import type { Problem } from "../../words/index.ts";
import type { Picture } from "./kinds.ts";

/** The longer side of a picture as it is sent, in dots. Models make bigger ones smaller themselves. */
export const SIDE = 1568;

/**
 * Makes a picture small enough to send. Drawing it anew also leaves out what a camera hides in it, such as the place
 * where it was taken.
 */
export async function small(file: Blob) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const pen = canvas.getContext("2d")!;
  // JPEG has no transparency, and black letters on black can't be read.
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise<Blob>((done, fail) =>
    canvas.toBlob((made) => (made ? done(made) : fail(new Error("No picture"))), "image/jpeg", 0.85),
  );
}

/** Lets the model on the server look at it. A page comes back as its text, a picture also with what is on it. */
export async function look(picture: Blob, as: "page" | "picture", language: string) {
  const response = await fetch(`/api/files/look?as=${as}`, {
    method: "POST",
    headers: { "Content-Type": "image/jpeg", "Content-Language": language },
    body: picture,
  }).catch(() => {
    throw new Expected("offline");
  });
  const answer = (await response.json().catch(() => ({}))) as { text?: string; about?: Picture; code?: Problem };
  if (answer.text === undefined) throw new Expected(answer.code ?? "failed");
  return { text: answer.text, about: answer.about };
}
