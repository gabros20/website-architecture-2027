"use client";

import type { ComponentProps } from "react";
import { Form } from "../../lib/Form.tsx";
import type { z } from "../../lib/zod.ts";
import { callAuth, type AuthCall } from "./account.ts";

interface Props extends Omit<ComponentProps<typeof Form<z.ZodMiniObject>>, "run"> {
  call: AuthCall;
  /** Goes along with the fields. */
  extra?: Record<string, unknown>;
}

/** A form that talks to the login service. */
export const AuthForm = ({ call, extra, ...form }: Props) => (
  <Form {...form} run={(fields) => callAuth(call, { ...fields, ...extra })} />
);
