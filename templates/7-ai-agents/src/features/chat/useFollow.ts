import { useEffect, useRef, useState } from "react";

export const toEnd = () => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
const atEnd = () => innerHeight + scrollY > document.documentElement.scrollHeight - 160;

/** Keeps the end of the answer in view, unless the reader scrolled up. Then there is a button that goes back. */
export function useFollow() {
  const near = useRef(true);
  const place = useRef(0);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const look = () => {
      place.current = scrollY;
      near.current = atEnd();
      setAway(!near.current);
    };
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, []);
  useEffect(() => {
    // The browser reports scrolling a moment later. Words that come in between must not pull the reader back.
    if (scrollY < place.current) near.current = atEnd();
    if (near.current) toEnd();
    place.current = scrollY;
  });
  return { away, follow: () => (near.current = true) };
}
