"use client";

import { Form } from "../../lib/Form.tsx";
import { useCall } from "../../lib/useCall.ts";
import type { Words } from "../../words/index.ts";
import { AuthForm } from "../account/AuthForm.tsx";
import { changeName } from "./actions.ts";
import { NewEmail, NewName } from "./input.ts";

interface Props {
  name: string;
  /** Without mail nobody could prove that an address is theirs. */
  mail: boolean;
  t: Words["profile"];
}

/** Two cards for the account page. */
export function Profile({ name, mail, t }: Props) {
  const call = useCall();
  return (
    <>
      <section className="card stack">
        <h2>{t.name.title}</h2>
        <Form
          schema={NewName}
          fields={[{ name: "name", label: t.name.label, autoComplete: "name", defaultValue: name }]}
          run={(to) => call(() => changeName(to))}
          send={t.name.send}
          said={t.name.said}
        />
      </section>
      {mail && (
        <section className="card stack">
          <h2>{t.email.title}</h2>
          <p>{t.email.text}</p>
          <AuthForm
            call="change-email"
            schema={NewEmail}
            fields={[{ name: "newEmail", label: t.email.label, type: "email", autoComplete: "email" }]}
            send={t.email.send}
            said={t.email.said}
          />
        </section>
      )}
    </>
  );
}
