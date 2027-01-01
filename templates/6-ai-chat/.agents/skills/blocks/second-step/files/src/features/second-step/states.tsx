import type { States } from "../../lib/state.ts";
import { Ask } from "./Ask.tsx";
import { SecondStep, TurnOn } from "./SecondStep.tsx";

const made = {
  totpURI: "otpauth://totp/Example:ada%40example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Example",
  backupCodes: Array.from({ length: 10 }, (_, at) => `aB3d${at}-xY7k${at}`),
};

const states: States = ({ secondStep: t }) => ({
  Off: <SecondStep isOn={false} hasPassword t={t} />,
  "Without a password": <SecondStep isOn={false} hasPassword={false} t={t} />,
  "Turning it on": (
    <section className="card stack">
      <h2>{t.title}</h2>
      <TurnOn {...made} t={t.on} done={() => {}} />
    </section>
  ),
  On: <SecondStep isOn hasPassword t={t} />,
  "After the password": <Ask t={t.ask} />,
});
export default states;
