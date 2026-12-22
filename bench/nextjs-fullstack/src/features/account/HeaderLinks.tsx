"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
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

  async function leave() {
    await callAuth("sign-out");
    router.push("/");
    router.refresh();
  }

  return (
    <button className="button quiet" onClick={() => void leave()}>
      Sign out
    </button>
  );
}
