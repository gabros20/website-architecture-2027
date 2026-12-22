import Link from "next/link";

export default function MissingPage() {
  return (
    <div className="page section stack">
      <h1>Nothing on this hook</h1>
      <p className="muted">The page moved or the address has a typo.</p>
      <Link className="button main" href="/">
        See all tools
      </Link>
    </div>
  );
}
