// What somebody reads who makes a key for a script of theirs.
export const keyWords = {
  title: "API keys",
  about: "A program with a key works in your name. Give each one its own, so you can take it back alone.",
  none: "You have no keys.",
  make: {
    title: "A new key",
    name: "What is it for?",
    may: "What may it do?",
    days: "How long does it work?",
    send: "Make the key",
    again:
      "A key goes on working after you sign out. So please sign in once more, and then you have five minutes to make one.",
    signIn: "Sign in again",
  },
  may: { read: "Read only", write: "Read and change" },
  days: { 30: "30 days", 90: "90 days", 365: "A year" },
  made: {
    title: "Your new key",
    text: "Put it where your program finds it now. We keep only a fingerprint of it, so nobody can show it to you again.",
    copy: "Copy",
    copied: "Copied",
  },
  over: "Over",
  ends: "Until",
  ended: "Ended on",
  used: "last used on",
  unused: "never used",
  remove: { ask: "Whatever uses it stops at once.", yes: "Delete", no: "Keep" },
};

export const keyProblems = {
  keyName: "Write what the key is for.",
  keyMay: "Choose what the key may do.",
  keyDays: "Choose how long the key works.",
  tooManyKeys: "You have 20 keys, and more don't fit. Delete one that you don't need any more.",
};
