import { inDays, type States } from "../../lib/state.ts";
import { ContactForm } from "./ContactForm.tsx";
import { Inbox } from "./Inbox.tsx";

const row = {
  id: "1",
  form: "contact",
  fields: { name: "Ada Kern", email: "ada@example.com", message: "Do you have time in March?" },
  shelf: null,
  createdAt: inDays(-1),
};

const states: States = ({ forms: t }) => ({
  "The form": <ContactForm t={t.contact} />,
  "The inbox, empty": <Inbox rows={[]} t={t.inbox} />,
  "The inbox, with something on the shelf": (
    <Inbox
      rows={[
        {
          ...row,
          id: "2",
          shelf: "links",
          fields: { ...row.fields, message: `https://example.com/${"a".repeat(90)}` },
        },
        row,
        { ...row, id: "3", form: "shop.example", fields: { name: "Ben", size: "L", colour: "green" } },
      ]}
      t={t.inbox}
    />
  ),
});
export default states;
