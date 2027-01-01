import { inDays, type States } from "../../lib/state.ts";
import { Underway, Uploads } from "./Uploads.tsx";

const upload = { id: "1", name: "Invoice.pdf", type: "application/pdf", size: 84_000, createdAt: inDays(-1) };
const long = "A long name that somebody has saved from their mail program without looking at it.pdf";
const sending = (key: string, name: string, type = "application/pdf") => ({
  key,
  file: new File(["1"], name, { type }),
});
const nothing = () => {};

const states: States = ({ uploads: t }) => ({
  "No file yet": <Uploads uploads={[]} t={t} />,
  "Two files": <Uploads uploads={[upload, { ...upload, id: "2", name: long, size: 4_200_000 }]} t={t} />,
  "On their way: one goes, one waits, one broke off and one can't go at all": (
    <Underway
      files={[
        { ...sending("1", "Plan.pdf"), share: 0.6 },
        { ...sending("2", "Waiting.pdf"), share: null },
        { ...sending("3", long), share: null, failed: "offline" },
        { ...sending("4", "page.html", "text/html"), share: null, failed: "uploadType" },
      ]}
      again={nothing}
      stop={nothing}
      t={t}
    />
  ),
});
export default states;
