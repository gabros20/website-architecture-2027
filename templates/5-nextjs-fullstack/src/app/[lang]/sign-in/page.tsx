import { NextPage } from "../../../features/account/account.ts";
import { SignIn } from "../../../features/account/forms.tsx";
import { seo } from "../../../lib/seo.ts";
import { mailWorks } from "../../../server/mail.server.ts";
import { getWords } from "../../../words/index.ts";

export async function generateMetadata() {
  const { title, description } = (await getWords()).signIn;
  return seo({ path: "/sign-in", title, description });
}

export default async function SignInPage({ searchParams }: PageProps<"/[lang]/sign-in">) {
  const [words, search] = await Promise.all([getWords(), searchParams]);
  return (
    <div className="page section narrow">
      <SignIn {...NextPage.parse(search)} mail={mailWorks()} t={words.signIn} />
    </div>
  );
}
