import type { Metadata } from "next";
import { Link } from "../../lib/Link.tsx";
import { getWords } from "../../words/index.ts";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getWords()).missing.title });

export default async function MissingPage() {
  const { missing } = await getWords();
  return (
    <div className="page section stack">
      <h1>{missing.title}</h1>
      <p className="muted">{missing.text}</p>
      <Link className="button main" href="/">
        {missing.back}
      </Link>
    </div>
  );
}
