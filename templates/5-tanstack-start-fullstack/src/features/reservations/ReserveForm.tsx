import { Form } from "../../lib/Form.tsx";
import { useCall } from "../../lib/useCall.ts";
import { useWords } from "../../words/index.ts";
import { makeReservation } from "./functions.ts";
import { today, When } from "./reservation.ts";

export function ReserveForm({ toolId }: { toolId: string }) {
  const call = useCall();
  const t = useWords().form;
  return (
    <section className="card stack">
      <h2>{t.heading}</h2>
      <Form
        schema={When}
        fields={[
          { name: "from", label: t.from, type: "date", min: today(), autoComplete: "off" },
          { name: "days", label: t.days, inputMode: "numeric", defaultValue: "2", autoComplete: "off" },
        ]}
        run={(when) => call(() => makeReservation({ data: { toolId, ...when } }))}
        send={t.send}
        said={t.done}
      />
    </section>
  );
}
