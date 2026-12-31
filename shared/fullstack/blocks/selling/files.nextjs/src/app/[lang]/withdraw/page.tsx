import { connection } from "next/server";
import { Withdrawal } from "../../../features/selling/Go.tsx";
import { seo } from "../../../lib/seo.ts";
import { getWords } from "../../../words/index.ts";

export async function generateMetadata() {
  const { title, text: description } = (await getWords()).selling.withdraw;
  return seo({ path: "/withdraw", title, description });
}

/** The law wants this to be easy to find, and to work without an account. */
export default async function WithdrawPage({ searchParams }: PageProps<"/[lang]/withdraw">) {
  await connection();
  const [{ number }, words] = await Promise.all([searchParams, getWords()]);
  const t = words.selling.withdraw;
  return (
    <div className="page section narrow">
      <div className="card stack">
        <h1>{t.title}</h1>
        <p>{t.text}</p>
        <Withdrawal number={typeof number === "string" ? number.slice(0, 40) : ""} t={t} />
      </div>
    </div>
  );
}
