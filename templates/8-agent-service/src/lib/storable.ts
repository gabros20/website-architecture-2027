/** Text from elsewhere that Postgres and every provider take. A program or a page can hold a zero, or half of a sign that
 * needs two, and one of them would stop everything that comes after it. */
export const storable = (text: string) => text.replaceAll("\0", "").toWellFormed();

/** Without signs that nobody sees: what a person reads and allows is then all that the model gets. The three that stay
 * join letters and emoji. */
export const visible = (text: string) =>
  text.replace(/(?!\n|\t|\u200c|\u200d|\ufe0f)[\p{Cc}\p{Cf}\p{Co}\p{Default_Ignorable_Code_Point}]/gu, "");
