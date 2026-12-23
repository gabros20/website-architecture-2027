import { notFound } from "next/navigation";
import { ForgotPassword } from "../../../features/account/forms.tsx";
import { unlisted } from "../../../lib/seo.ts";
import { mailWorks } from "../../../server/mail.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).links.forgot.title);

export default async function ForgotPasswordPage() {
  if (!mailWorks()) notFound();
  const words = await getWords();
  return (
    <div className="page section narrow">
      <ForgotPassword t={words.links.forgot} />
    </div>
  );
}
