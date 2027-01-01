// What the inbox does on the server. In Next.js this is a Server Action with the same name.
import type { Move } from "./form.ts";
import { move } from "./functions.ts";

export const moveMessage = (data: Move) => move({ data });
