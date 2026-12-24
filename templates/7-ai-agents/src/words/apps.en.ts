// The words around other apps that may use the assistant.
export const apps = {
  title: "Apps that may use your assistant",
  lead: "Claude, ChatGPT and other programs that speak MCP can read your files and ask your assistant. Give the program this address. It then sends you here, and you decide.",
  agents: "Agents of other companies that speak A2A only need the address of this site:",
  wants: (name: string) => `Let ${name} in?`,
  from: (host: string) => `The app comes from ${host}. It chose its name itself, so go by this address.`,
  may: "Then it can:",
  rights: [
    "read and search all your files",
    "ask your assistant, which also knows your memory and your connected services",
    "use up your limits with its questions",
  ],
  mayNot: "Whatever needs your yes still waits for you here. You can disconnect the app at any time.",
  back: (host: string) => `After your answer you go on to ${host}.`,
  here: "After your answer you go on to a program on this computer.",
  yes: "Let it in",
  no: "No",
  left: "Done. You can close this page if nothing else happens.",
  unknown: "We don't know this app. Start again there.",
  since: (host: string, day: string) => `${host}, since ${day}`,
  remove: (name: string) => `Disconnect ${name}`,
};
