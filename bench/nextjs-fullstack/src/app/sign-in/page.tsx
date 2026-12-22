import { NextPage } from "../../features/account/account.ts";
import { SignInForm } from "../../features/account/SignInForm.tsx";
import { seo } from "../../lib/seo.ts";

export const metadata = seo({
  path: "/sign-in",
  title: "Sign in | Full-stack React",
  description: "Sign in or create an account to book a machine at the print studio.",
});

export default async function SignIn({ searchParams }: PageProps<"/sign-in">) {
  const { next = "/my" } = NextPage.parse(await searchParams);
  return (
    <div className="page section narrow">
      <SignInForm next={next} />
    </div>
  );
}
