// Booking a time, the page of a guest, and the plan for staff.
export const booking = {
  /** A line for each offer in features/booking/offers.ts. */
  offers: {
    call: { title: "A call, 30 minutes", description: "Pick a time and tell us what it is about. We call you." },
  },
  /** What staff can close, by its key in offers.ts. */
  things: { "person:me": "My calendar" } as Record<string, string>,
  form: {
    day: "Day",
    clock: "All times by the clock in",
    yours: "On your clock:",
    none: "Nothing is free at the moment. Look again in a few days.",
    name: "Your name",
    email: "Your email",
    note: "What is it about?",
    trap: "Leave this field empty",
    send: "Book this time",
    choose: "Choose a time first.",
    booked: "It's booked. The details are on their way to you by email, with a link to move or cancel it.",
    asked: "We've got your request, and the time is kept for you. You'll hear from us by email.",
    unsent: "That didn't work. Check the fields, choose another time or try again in a few minutes.",
  },
  guest: {
    booked: "Booked",
    asked: "Waiting for our answer",
    cancelled: "Cancelled",
    over: "This time is over.",
    move: "Another time",
    moveText: "Your old time stays yours until the new one is booked.",
    moveNow: "Move it there",
    cancel: "Can't come?",
    cancelText: "Then the time is free for somebody else.",
    cancelNow: "Cancel the booking",
    again: "Book a new time",
  },
  plan: {
    title: "Bookings",
    asked: "Waiting for your answer",
    until: "Answer by",
    accept: "Accept",
    decline: "Decline",
    ahead: "Coming up",
    none: "Nobody has booked yet.",
    cancel: "Cancel",
    sure: "Really cancel?",
    closed: "Closed",
    closedText: "Nobody can book in this time. What is booked already stays, so cancel that first.",
    thing: "What",
    from: "From",
    to: "Until",
    close: "Close",
    open: "Open again",
  },
};

export const bookingProblems = {
  changed: "This has changed since you opened the page. Load it again and look once more.",
  sentBefore: "You've sent this form already. Look at your mail, or load the page again to book another time.",
  over: "This booking can't be changed any more.",
  order: "The end has to be after the beginning.",
};
