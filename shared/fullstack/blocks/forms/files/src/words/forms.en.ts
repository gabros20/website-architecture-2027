// The contact page, and the inbox where staff read what came in.
export const forms = {
  contact: {
    title: "Write to us",
    description: "Ask us anything. We answer by email.",
    lead: "Ask us anything. We answer by email.",
    name: "Your name",
    email: "Your email",
    message: "Your message",
    trap: "Leave this field empty",
    send: "Send the message",
    sent: "Your message has arrived. We'll write back by email.",
    unsent: "Your message didn't get through. Check the fields and send it again in a few minutes.",
  },
  inbox: {
    title: "Messages",
    none: "Nobody has written yet.",
    shelf: "May be spam",
    shelfText: "These were not mailed to you. After 30 days they are deleted.",
    arrived: "Arrived",
    release: "It's a real message",
    remove: "Delete",
    sure: "Delete for good?",
    keep: "Keep",
    trap: "a hidden field was filled in",
    elsewhere: "sent from another website",
    links: "many links",
    flood: "too many messages in one hour",
  },
};

export const formProblems = {
  empty: "Fill this in.",
  tooLong: "This is too long.",
};
