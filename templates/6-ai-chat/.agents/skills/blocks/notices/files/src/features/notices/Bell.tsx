"use client";

import { useEffect, useState } from "react";
import { whileVisible } from "../../lib/while-visible.ts";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { localize } from "../../words/locales.ts";
import { COUNT } from "./notice.ts";

const SECONDS = 30;

/** The link in the navigation. It asks for its number by itself, so no page has to wait for it. */
export function Bell({ t }: { t: Words["notices"] }) {
  const { locale } = useLanguage();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    async function ask() {
      const answer = await fetch("/api/notices");
      // An error makes the next question wait longer.
      if (!answer.ok) throw new Error(`The bell got ${answer.status}`);
      setUnread(((await answer.json()) as { unread: number }).unread);
    }
    const now = () => void ask().catch(() => {});
    now();
    addEventListener(COUNT, now);
    const stop = whileVisible(ask, SECONDS);
    return () => {
      removeEventListener(COUNT, now);
      stop();
    };
  }, []);
  const number = unread === 100 ? "99+" : unread;
  return (
    <a href={localize("/notices", locale)} aria-label={unread ? `${t.title} ${number} ${t.unread}` : undefined}>
      {t.title} {unread > 0 && <span className="badge">{number}</span>}
    </a>
  );
}
