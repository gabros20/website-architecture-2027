import { createFileRoute } from "@tanstack/react-router";
import { ContactForm } from "../features/forms/ContactForm.tsx";
import { seo } from "../lib/seo.ts";
import { useWords } from "../words/index.ts";

export const Route = createFileRoute("/contact")({
  head: ({ matches, match }) => {
    const { title, description } = match.context.words.forms.contact;
    return seo({ matches, match, path: "/contact", title, description });
  },
  component: Contact,
});

function Contact() {
  const t = useWords().forms.contact;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="muted lead">{t.lead}</p>
      <ContactForm t={t} />
    </div>
  );
}
