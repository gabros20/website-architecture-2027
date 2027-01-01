"use client";

import { Form } from "../../lib/Form.tsx";
import { useCall } from "../../lib/useCall.ts";
import type { Words } from "../../words/index.ts";
import { makeReservation } from "./actions.ts";
import { today, When } from "./reservation.ts";

export function ReserveForm({ toolId, t }: { toolId: string; t: Words["form"] }) {
  const call = useCall();
  return (
    <section className="card stack">
      <h2>{t.heading}</h2>
      <Form
        schema={When}
        fields={[
          { name: "from", label: t.from, type: "date", min: today(), autoComplete: "off" },
          { name: "days", label: t.days, inputMode: "numeric", defaultValue: "2", autoComplete: "off" },
        ]}
        run={(when) => call(() => makeReservation({ toolId, ...when }))}
        send={t.send}
        said={t.done}
      />
    </section>
  );
}
