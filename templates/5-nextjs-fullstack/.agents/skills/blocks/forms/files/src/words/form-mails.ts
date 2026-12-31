// What you get when a visitor sends a form. Nothing a visitor wrote is in the subject. `site` is the name of the website.

export const formMails = {
  en: {
    message: (form: string, site: string, link: string) => ({
      subject: `New message at ${site} (${form})`,
      end: `--\nAnswer this mail to write back.${link && ` All messages: ${link}`}`,
    }),
    shelf: (count: number, site: string, link: string) => ({
      subject: `Messages that may be spam at ${site}: ${count}`,
      text: `They were not mailed to you. Have a look whether a real one is among them. After 30 days they are deleted.\n\n${link}`,
    }),
  },
  // hungarian:start
  hu: {
    message: (form: string, site: string, link: string) => ({
      subject: `Új üzenet érkezett: ${site} (${form})`,
      end: `--\nHa erre a levélre válaszolsz, a feladónak írsz.${link && ` Az összes üzenet: ${link}`}`,
    }),
    shelf: (count: number, site: string, link: string) => ({
      subject: `Spamgyanús üzenetek: ${site} (${count})`,
      text: `Ezeket nem küldtük el neked. Nézd át őket, hátha van köztük valódi. 30 nap után törlődnek.\n\n${link}`,
    }),
  },
  // hungarian:end
};
