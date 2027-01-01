// What the pages of teams do on the server. In Next.js these are Server Actions with the same names.
import type { z } from "../../lib/zod.ts";
import { accept, add, cancel, invite, out, remove, rename, role } from "./functions.ts";
import type { Gone, Invite, Joining, NewRole, NewTeam, Out, Rename, Uninvite } from "./input.ts";

export const addTeam = (data: z.input<typeof NewTeam>) => add({ data });
export const renameTeam = (data: z.input<typeof Rename>) => rename({ data });
export const deleteTeam = (data: z.input<typeof Gone>) => remove({ data });
export const inviteTo = (data: z.input<typeof Invite>) => invite({ data });
export const uninvite = (data: z.input<typeof Uninvite>) => cancel({ data });
export const giveRole = (data: z.input<typeof NewRole>) => role({ data });
export const takeOut = (data: z.input<typeof Out>) => out({ data });
export const joinTeam = (data: z.input<typeof Joining>) => accept({ data });
