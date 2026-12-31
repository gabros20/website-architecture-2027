import { ContactForm } from "../../../features/forms/ContactForm.tsx";
import { seo } from "../../../lib/seo.ts";
import { getWords } from "../../../words/index.ts";

export async function generateMetadata() {
  const { title, description } = (await getWords()).forms.contact;
  return seo({ path: "/contact", title, description });
}

export default async function Contact() {
  const t = (await getWords()).forms.contact;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="muted lead">{t.lead}</p>
      <ContactForm t={t} />
    </div>
  );
}
