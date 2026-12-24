"use client";

import { useLanguage } from "../words/client.tsx";

/**
 * The line at the top of the window: something is on its way. A fast answer never shows it. With `leaving`, the page
 * below steps back, because it is the old one.
 */
export const Progress = ({ leaving = false }: { leaving?: boolean }) => (
  <span className={leaving ? "progress leaving" : "progress"} role="progressbar" aria-label={useLanguage().loading} />
);
