import { Link } from "../../lib/Link.tsx";
import { getWords } from "../../words/index.ts";
import { LanguageSwitch, SignOut, WatchAccount } from "./HeaderLinks.tsx";
import { getUser } from "./user.server.ts";

const rays = Array.from({ length: 12 }, (_, i) => i * 30);

export async function Header() {
  const [user, { nav }] = await Promise.all([getUser(), getWords()]);
  return (
    <header className="page bar">
      <Link className="brand" href="/">
        <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
          {rays.map((angle) => (
            <path key={angle} d="M22 0h8l-5 18h-4z" transform={`rotate(${angle} 24 24)`} />
          ))}
        </svg>
        Full-stack Next.js
      </Link>
      <nav aria-label={nav.label}>
        <Link href="/tools">{nav.machines}</Link>
        {user ? <Link href="/my">{nav.mine}</Link> : <Link href="/sign-in">{nav.signIn}</Link>}
      </nav>
      {user && <SignOut label={nav.signOut} />}
      <WatchAccount />
      <LanguageSwitch />
    </header>
  );
}
