// The words of the file pages.
export const files = {
  title: "Your files",
  lead: "Ask about them in any conversation. Your browser reads each file and sends us only its text, so the file itself never leaves your device.",
  none: "You haven't added any files yet.",
  pages: (n: number) => (n === 1 ? "1 page" : `${n} pages`),
  page: (n: number) => `Page ${n}`,
  delete: (name: string) => `Delete ${name}`,
  sure: "Delete it for good? Conversations keep what they have already quoted from it.",
  yes: "Delete",
  no: "Keep it",
  back: "All files",
  earlier: "Earlier",
  later: "Later",
};
