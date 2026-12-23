import { NextPage } from "../../../features/account/account.ts";
import { SignInForm } from "../../../features/account/SignInForm.tsx";
import { seo } from "../../../lib/seo.ts";
import { getLocale, getWords } from "../../../words/index.ts";
import { localize } from "../../../words/locales.ts";

export async function generateMetadata() {
  const { title, description } = (await getWords()).signIn;
  return seo({ path: "/sign-in", title, description });
}

export default async function SignIn({ searchParams }: PageProps<"/[lang]/sign-in">) {
  const [locale, words] = await Promise.all([getLocale(), getWords()]);
  const { next = localize("/account", locale) } = NextPage.parse(await searchParams);
  return (
    <div className="page section narrow">
      <SignInForm next={next} t={words.signIn} />
    </div>
  );
}
