"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { callAuth } from "./account.ts";

/** A link that knows when its page, or a page below it, is open. */
export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const path = usePathname();
  const active = path === href || path.startsWith(`${href}/`);
  return (
    <Link href={href} {...(active && { className: "active", "aria-current": "page" })}>
      {children}
    </Link>
  );
}

export function SignOut() {
  const router = useRouter();
  const [stillIn, setStillIn] = useState<string | null>(null);

  async function leave() {
    const failed = await callAuth("sign-out");
    setStillIn(failed);
    // Somebody at a shared computer has to know that the account is still open.
    if (failed) return;
    router.push("/");
    router.refresh();
  }

  return (
    <>
      <button className="button quiet" onClick={() => void leave()}>
        Sign out
      </button>
      {stillIn && (
        <p className="notice danger" role="alert">
          {stillIn}
        </p>
      )}
    </>
  );
}
