import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * The text of a box. On a slow connection people type before React has started. It would empty the box, so this takes
 * over what is already there.
 */
export function useTyped(box: RefObject<HTMLTextAreaElement | null>) {
  const [text, setText] = useState("");
  useLayoutEffect(() => {
    // oxlint-disable-next-line react-hooks/set-state-in-effect -- the text is in the page, not in React
    if (box.current?.value) setText(box.current.value);
  }, [box]);
  return [text, setText] as const;
}
