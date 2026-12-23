// The words of the print studio, the example of this template. A project made with --blank has none of them.
import type * as english from "./studio.en.ts";

export const studio: typeof english.studio = {
  loans: {
    title: "Kölcsönzések",
    late: (count) => (count === 0 ? "Semmi sem késik." : `${count} gép késik.`),
    show: "Szűrő",
    views: { out: "Kint lévők", late: "Késők", all: "Mind" },
    search: "Keresés a kölcsönzések között",
    placeholder: "Gép vagy tag",
    emptyTitle: "Itt nincs kölcsönzés",
    nothingMatches: "Erre a keresésre nincs találat.",
    empty: "Adj kölcsön egy gépet, és itt megjelenik.",
    machine: "Gép",
    member: "Tag",
    due: "Határidő",
    state: "Állapot",
    action: "Művelet",
    states: { out: "Kint", late: "Késik", back: "Visszajött" },
    takeBack: "Visszavétel",
    stillOut: (tool, why) => `${tool}: még kint van. ${why}`,
  },
  lend: {
    open: "Gép kölcsönadása",
    machine: "Gép",
    pick: "Válassz egyet",
    member: "Tag",
    days: "Hány napra",
    send: "Kölcsönadás",
    cancel: "Mégse",
    wrong: {
      tool: "Válassz gépet.",
      member: "Írd be, ki viszi el.",
      number: "Számmal írd be a napokat.",
      whole: "Csak egész napot adhatsz meg.",
      least: "Legalább egy napra add kölcsön.",
      most: "Legfeljebb 30 napra adhatod ki.",
    },
  },
  tools: {
    title: "Gépek",
    terms: (price, kilos) => `napi ${price}, ${kilos} kg`,
    free: "A polcon",
    lent: "Kiadva",
  },
};

export const studioErrors: typeof english.studioErrors = {
  tool_taken: "Ezt épp most vitte el valaki. Válassz másik gépet.",
};
