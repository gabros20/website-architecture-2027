// The page shows the code that runs, read from the files at build time. It cannot be out of date.
import answer from "../chat/answer.server.ts?raw";
import sent from "../chat/sent.server.ts?raw";
import page from "../chat/useAnswer.ts?raw";
import tools from "../files/tools.server.ts?raw";
import { quote } from "./quote.ts";

export const code = {
  request: quote(sent, "export async function readSent("),
  money: quote(answer, "const held = await holdFor("),
  tool: quote(tools, "search_files: tool({"),
  page: quote(page, "for await (const part of readEvents"),
};
