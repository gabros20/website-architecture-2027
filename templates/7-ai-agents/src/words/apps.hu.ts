// Más alkalmazások, amelyek használhatják az asszisztenst.
export const apps = {
  title: "Alkalmazások, amelyek használhatják az asszisztensedet",
  lead: "A Claude, a ChatGPT és minden más program, amely ismeri az MCP-t, olvashatja a fájljaidat és kérdezheti az asszisztensedet. Add meg neki ezt a címet. Ezután ide küld téged, és te döntesz.",
  agents: "Más cégek ügynökeinek, amelyek ismerik az A2A-t, elég ennek az oldalnak a címe:",
  wants: (name: string) => `Beengeded? ${name}`,
  from: (host: string) => `Az alkalmazás innen jön: ${host}. A nevét maga választotta, ezért erre a címre figyelj.`,
  may: "Ha beengeded:",
  rights: [
    "az összes fájlodat olvashatja, és kereshet bennük",
    "kérdezheti az asszisztensedet, amely az emlékeidet és a csatlakoztatott szolgáltatásaidat is ismeri",
    "a kérdései a te keretedből fogynak",
  ],
  mayNot: "Ami eddig az igenedre várt, az ezután is itt vár rád. Az alkalmazást bármikor leválaszthatod.",
  back: (host: string) => `A válaszod után itt folytatod: ${host}.`,
  here: "A válaszod után egy ezen a gépen futó programban folytatod.",
  yes: "Beengedem",
  no: "Nem",
  left: "Kész. Ha nem történik semmi, bezárhatod ezt az oldalt.",
  unknown: "Ezt az alkalmazást nem ismerjük. Kezdd újra ott, ahonnan jöttél.",
  since: (host: string, day: string) => `${host}, ${day} óta`,
  remove: (name: string) => `Leválasztás: ${name}`,
};
