import { Link } from "../../lib/Link.tsx";
import { seo } from "../../lib/seo.ts";
import { getWords } from "../../words/index.ts";

export async function generateMetadata() {
  const { title, description } = (await getWords()).home;
  return seo({ path: "/", title, description });
}

export default async function Home() {
  const words = (await getWords()).home;
  return (
    <section className="page section stack">
      <h1>{words.title}</h1>
      <p className="muted lead">{words.lead}</p>
      <Link className="button main" href="/sign-in">
        {words.start}
      </Link>
    </section>
  );
}
