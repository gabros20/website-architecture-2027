import { useId, type ReactNode } from "react";

interface FieldProps {
  label: string;
  wrong?: string | undefined;
  children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}

/** A label, a control and its error, wired together for screen readers. */
export function Field({ label, wrong, children }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(wrong ? { id, "aria-invalid": true, "aria-describedby": `${id}-wrong` } : { id })}
      {wrong && (
        <p className="error" id={`${id}-wrong`}>
          {wrong}
        </p>
      )}
    </div>
  );
}
