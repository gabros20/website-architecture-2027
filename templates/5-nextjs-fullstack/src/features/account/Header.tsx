import { brand } from "../../lib/brand.ts";
import { Link } from "../../lib/Link.tsx";
import { getWords } from "../../words/index.ts";
import { LanguageSwitch, SignOut, WatchAccount } from "./HeaderLinks.tsx";
import { getUser } from "./user.server.ts";

const rays = Array.from({ length: 12 }, (_, i) => i * 30);

export async function Header() {
  const [user, words] = await Promise.all([getUser(), getWords()]);
  const { nav } = words;
  return (
    <header className="page bar">
      <Link className="brand" href="/">
        <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
          {rays.map((angle) => (
            <path key={angle} d="M22 0h8l-5 18h-4z" transform={`rotate(${angle} 24 24)`} />
          ))}
        </svg>
        {brand}
      </Link>
      <nav aria-label={nav.label}>
        {/* example:start */}
        <Link href="/tools">{words.tools.nav}</Link>
        {user && <Link href="/my">{words.mine.nav}</Link>}
        {/* example:end */}
        {user ? <Link href="/account">{nav.account}</Link> : <Link href="/sign-in">{nav.signIn}</Link>}
      </nav>
      {user && <SignOut label={nav.signOut} />}
      <WatchAccount signedIn={!!user} />
      <LanguageSwitch />
    </header>
  );
}
