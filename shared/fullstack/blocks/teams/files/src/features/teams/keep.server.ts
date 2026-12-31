import { invitations } from "./tables.server.ts";

/** The address of somebody who never came. */
export const oldInvitations = { column: invitations.expiresAt, days: 0 };
