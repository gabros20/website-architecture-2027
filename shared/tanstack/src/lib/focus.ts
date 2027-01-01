/** For `ref`. What just appeared goes on from where the person was, and is read aloud. */
export const focus = (here: HTMLElement | null) => here?.focus();

/** The place to go on from when the button or link that was pressed is gone. Whoever is inside already stays there. */
export function focusPage() {
  const main = document.querySelector("main");
  if (!main?.contains(document.activeElement)) main?.focus({ preventScroll: true });
}
