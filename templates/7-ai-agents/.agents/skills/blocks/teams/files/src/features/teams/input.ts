import { z } from "../../lib/zod.ts";
import { locales } from "../../words/locales.ts";
import { Address } from "../account/account.ts";

const name = z.string().check(z.trim(), z.minLength(1, "teamName"), z.maxLength(100, "longName"));
const team = z.uuid();

/** What somebody types. */
export const TeamName = z.object({ name });

// What goes to the server. The id of a new team comes from the browser: sent twice, it is still one team.
export const NewTeam = z.object({ id: z.uuid(), name });
export const Rename = z.object({ team, name });
/** `locale` is the language of the mail: that of whoever invites, because nobody knows the other one. */
export const Invite = z.extend(Address, { team, locale: z.enum(locales) });
export const Uninvite = z.object({ team, email: z.string().check(z.maxLength(320)) });
export const NewRole = z.object({ team, user: z.string().check(z.maxLength(100)), role: z.enum(["owner", "member"]) });
export const Out = z.object({ team, user: z.string().check(z.maxLength(100)) });
export const Gone = z.object({ team });
export const Joining = z.object({ invitation: z.uuid() });

/** What stands in an address can be anything. */
export const isId = (text: string) => z.uuid().safeParse(text).success;
