"use client";

import { useState } from "react";
import { useReady } from "../../lib/ready.ts";
import { z } from "../../lib/zod.ts";
import { useLanguage, useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { delocalize, localize } from "../../words/locales.ts";
import { Address, ChangedPassword, Credentials, goToGoogle, Leaving, NewAccount, NewPassword } from "./account.ts";
import { AuthForm } from "./AuthForm.tsx";

/** What a form turns into when it is done. */
function Done({
  t,
  signIn,
  next,
}: {
  t: { title: string; text: string };
  signIn?: string | undefined;
  next?: string | undefined;
}) {
  const { locale } = useLanguage();
  return (
    <div className="card stack readable" role="status">
      <h1>{t.title}</h1>
      <p>{t.text}</p>
      {signIn && (
        <a
          className="button main"
          href={localize("/sign-in", locale) + (next ? `?${new URLSearchParams({ next })}` : "")}
        >
          {signIn}
        </a>
      )}
    </div>
  );
}

interface SignInProps {
  /** Where to go afterwards. An address on this site: the page has checked it. */
  next?: string | undefined;
  /** What went wrong at Google, from the address of the page. */
  error?: string | undefined;
  /** New accounts have to confirm their address. */
  mail: boolean;
  google: boolean;
  t: Words["signIn"];
}

export function SignIn({ next = "/account", error, mail, google, t }: SignInProps) {
  const { locale } = useLanguage();
  // In the language of this page, which may have changed since the address was written down.
  const to = localize(delocalize(next), locale);
  const ready = useReady();
  const [isNew, setIsNew] = useState(false);
  const [sent, setSent] = useState(false);
  if (sent) return <Done t={t.sent} />;
  return (
    <div className="card stack">
      <h1>{isNew ? t.create : t.signIn}</h1>
      <AuthForm
        call={isNew ? "sign-up/email" : "sign-in/email"}
        schema={isNew ? NewAccount : Credentials}
        fields={[
          ...(isNew ? [{ name: "name", label: t.name, autoComplete: "name" }] : []),
          { name: "email", label: t.email, type: "email", autoComplete: "username" },
          {
            name: "password",
            label: t.password,
            type: "password",
            autoComplete: isNew ? "new-password" : "current-password",
          },
        ]}
        // The mail that confirms an address brings the visitor back here.
        extra={{ callbackURL: to }}
        send={isNew ? t.send : t.signIn}
        leaves={!isNew || !mail}
        // A new document: what this tab remembers was made for a visitor without an account.
        done={() => (isNew && mail ? setSent(true) : location.replace(to))}
      >
        <button className="button quiet" type="button" disabled={!ready} onClick={() => setIsNew(!isNew)}>
          {isNew ? t.haveOne : t.isNew}
        </button>
      </AuthForm>
      {google && <GoogleButton to={to} error={error} label={t.google} />}
      {mail && !isNew && (
        <p className="small">
          <a href={localize("/forgot-password", locale)}>{t.forgot}</a>
        </p>
      )}
    </div>
  );
}

/** Google also makes the account when there is none yet. */
function GoogleButton({ to, error, label }: { to: string; error: string | undefined; label: string }) {
  const { locale } = useLanguage();
  const say = useProblem();
  const ready = useReady();
  const [problem, setProblem] = useState(error ?? null);
  const back = `${localize("/sign-in", locale)}?${new URLSearchParams({ next: to })}`;
  return (
    <>
      {problem && (
        <p className="notice danger" role="alert">
          {say(problem)}
        </p>
      )}
      <button
        className="button"
        type="button"
        disabled={!ready}
        onClick={() => void goToGoogle(to, back).then(setProblem)}
      >
        {label}
      </button>
    </>
  );
}

export function ForgotPassword({ t }: { t: Words["links"]["forgot"] }) {
  const [sent, setSent] = useState(false);
  if (sent) return <Done t={t.done} />;
  return (
    <div className="card stack">
      <h1>{t.title}</h1>
      <p>{t.text}</p>
      <AuthForm
        call="request-password-reset"
        schema={Address}
        fields={[{ name: "email", label: t.email, type: "email", autoComplete: "username" }]}
        send={t.send}
        done={() => setSent(true)}
      />
    </div>
  );
}

export function ChooseNewPassword({ token = "", t }: { token?: string | undefined; t: Words["links"]["newPassword"] }) {
  const [changed, setChanged] = useState(false);
  if (changed) return <Done t={t.done} signIn={t.signIn} />;
  return (
    <div className="card stack">
      <h1>{t.title}</h1>
      <AuthForm
        call="reset-password"
        schema={NewPassword}
        fields={[{ name: "newPassword", label: t.password, type: "password", autoComplete: "new-password" }]}
        extra={{ token }}
        send={t.send}
        done={() => setChanged(true)}
      />
    </div>
  );
}

const nothing = z.object({});

interface ConfirmEmailProps {
  token?: string | undefined;
  next?: string | undefined;
  t: Omit<Words["links"]["confirm"], "signIn"> & { signIn?: string };
}

/** A button, because programs that check mail open every link in it. Only a person confirms. */
export function ConfirmEmail({ token = "", next, t }: ConfirmEmailProps) {
  const [confirmed, setConfirmed] = useState(false);
  if (confirmed) return <Done t={t.done} signIn={t.signIn} next={next} />;
  return (
    <div className="card stack">
      <h1>{t.title}</h1>
      <p>{t.text}</p>
      <AuthForm call="verify-email" schema={nothing} extra={{ token }} send={t.send} done={() => setConfirmed(true)} />
    </div>
  );
}

export function ChangePassword({ t }: { t: Words["account"]["change"] }) {
  const [changed, setChanged] = useState(false);
  return (
    <section className="card stack">
      <h2>{t.title}</h2>
      <AuthForm
        call="change-password"
        schema={ChangedPassword}
        fields={[
          { name: "currentPassword", label: t.current, type: "password", autoComplete: "current-password" },
          { name: "newPassword", label: t.next, type: "password", autoComplete: "new-password" },
        ]}
        // Whoever knew the old one is signed out everywhere.
        extra={{ revokeOtherSessions: true }}
        send={t.send}
        done={() => setChanged(true)}
      />
      {changed && (
        <p className="notice success" role="status">
          {t.done}
        </p>
      )}
    </section>
  );
}

/** Instead of ChangePassword, for somebody who came with Google and has none. The way to one goes through a mail. */
export function NoPassword({ mail, t }: { mail: boolean; t: Words["account"]["google"] }) {
  const { locale } = useLanguage();
  return (
    <section className="card stack readable">
      <h2>{t.title}</h2>
      <p>
        {t.text} {mail && t.why}
      </p>
      {mail && (
        <a className="button" href={localize("/forgot-password", locale)}>
          {t.choose}
        </a>
      )}
    </section>
  );
}

interface DeleteAccountProps {
  hasPassword: boolean;
  /** What else goes with the account. */
  also?: string | undefined;
  /** Why it can't go yet. The server refuses too, see server/leaving.ts. */
  notYet?: string | undefined;
  t: Words["account"]["leave"];
}

/** Asks for the password. Without one, the login service wants a visitor who signed in within the last five minutes. */
export function DeleteAccount({ hasPassword, also, notYet, t }: DeleteAccountProps) {
  const { locale } = useLanguage();
  return (
    <section className="card stack readable">
      <h2>{t.title}</h2>
      <p>{notYet ?? t.text}</p>
      {!notYet && also && <p className="notice">{also}</p>}
      {!notYet && (
        <AuthForm
          call="delete-user"
          schema={hasPassword ? Leaving : nothing}
          fields={
            hasPassword
              ? [{ name: "password", label: t.password, type: "password", autoComplete: "current-password" }]
              : []
          }
          send={t.send}
          leaves
          done={() => location.replace(localize("/", locale))}
        />
      )}
    </section>
  );
}
