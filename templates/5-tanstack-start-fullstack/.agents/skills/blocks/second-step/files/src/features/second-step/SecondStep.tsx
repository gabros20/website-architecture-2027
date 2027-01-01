"use client";

import { useState } from "react";
import { Copy } from "../../lib/Copy.tsx";
import { Form } from "../../lib/Form.tsx";
import type { Words } from "../../words/index.ts";
import { callAuth, Leaving } from "../account/account.ts";
import { AuthForm } from "../account/AuthForm.tsx";
import { qr } from "./qr.ts";
import { AppCode, keyIn } from "./step.ts";

interface Made {
  totpURI: string;
  backupCodes: string[];
}

interface Props {
  isOn: boolean;
  /** Somebody who only came with Google has none, and the first step is a password. */
  hasPassword: boolean;
  t: Words["secondStep"];
}

/** A new document: the session is a new one, and every page may show something else now. */
const again = () => location.reload();

/** A card for the account page: turns the second step on and off. */
export function SecondStep({ isOn, hasPassword, t }: Props) {
  const [made, setMade] = useState<Made | null>(null);
  const password = [{ name: "password", label: t.password, type: "password", autoComplete: "current-password" }];
  return (
    <section className="card stack readable">
      <h2>{t.title}</h2>
      {isOn ? (
        <>
          <p className="badge success">{t.isOn}</p>
          <p>{t.off.text}</p>
          <AuthForm
            call="two-factor/disable"
            schema={Leaving}
            fields={password}
            send={t.off.send}
            leaves
            done={again}
          />
        </>
      ) : made ? (
        <TurnOn {...made} t={t.on} done={again} />
      ) : (
        <>
          <p>{t.text}</p>
          {hasPassword ? (
            <Form
              schema={Leaving}
              fields={password}
              run={(fields) => callAuth("two-factor/enable", fields, (said) => setMade(said as unknown as Made))}
              send={t.begin}
            />
          ) : (
            <p>{t.noPassword}</p>
          )}
        </>
      )}
    </section>
  );
}

/** Nothing has changed until the first code was right: an app that has the wrong key would lock its owner out. */
export function TurnOn({ totpURI, backupCodes, t, done }: Made & { t: Words["secondStep"]["on"]; done: () => void }) {
  const dots = qr(totpURI);
  return (
    <>
      <h3>{t.app}</h3>
      <p>{t.scan}</p>
      {dots && (
        // Dark on light in both looks, with an empty edge: cameras want it so.
        <svg viewBox="-4 -4 65 65" width="260" role="img" aria-label={t.picture} shapeRendering="crispEdges">
          <path d="M-4-4h65v65h-65z" fill="white" />
          <path d={dots} fill="black" />
        </svg>
      )}
      <p>
        <a href={totpURI}>{t.here}</a>
      </p>
      <p>
        {t.key} <code>{keyIn(totpURI)}</code>
      </p>
      <h3>{t.spare}</h3>
      <p>{t.keep}</p>
      <ul className="cluster">
        {backupCodes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <Copy text={backupCodes.join("\n")} label={t.copy} done={t.copied} className="button" />
      <h3>{t.last}</h3>
      <AuthForm
        call="two-factor/verify-totp"
        schema={AppCode}
        fields={[{ name: "code", label: t.code, inputMode: "numeric", autoComplete: "one-time-code" }]}
        send={t.send}
        leaves
        done={done}
      />
    </>
  );
}
