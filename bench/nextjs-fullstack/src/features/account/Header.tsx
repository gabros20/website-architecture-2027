import Link from "next/link";
import { NavLink, SignOut } from "./HeaderLinks.tsx";
import { getUser } from "./user.server.ts";

const rays = Array.from({ length: 12 }, (_, i) => i * 30);

/** Reads the session itself, so the layout does not hold back the page while it waits. */
export async function Header() {
  const user = await getUser();
  return (
    <header className="page bar">
      <Link className="brand" href="/">
        <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
          {rays.map((angle) => (
            <path key={angle} d="M22 0h8l-5 18h-4z" transform={`rotate(${angle} 24 24)`} />
          ))}
        </svg>
        Full-stack React
      </Link>
      <nav aria-label="Main">
        <NavLink href="/tools">Machines</NavLink>
        {user ? <NavLink href="/my">My reservations</NavLink> : <NavLink href="/sign-in">Sign in</NavLink>}
      </nav>
      {user && <SignOut />}
    </header>
  );
}
