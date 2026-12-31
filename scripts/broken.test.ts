// bun test scripts: what scripts/broken.ts takes out is a guard, one at a time, and nothing else.
import { expect, test } from 'bun:test';
import { breaks } from './broken.ts';

test('every question for the owner is taken out once', () => {
  const text = `export const inTeam = (db: Db, userId: string) => exists(1);
export const rename = (db: Db, userId: string, id: string) =>
  db.update(mugs).set({ a: 1 }).where(and(eq(mugs.id, id), eq(mugs.userId, userId), inTeam(db, userId, team)));
export async function close(db: Db, staffId: string) {
  if (!(await isStaff(db, staffId))) throw new Expected("failed");
}
`;
  const all = breaks(text);
  expect(all.map(({ line, was }) => `${line} ${was}`)).toEqual(['3 eq(mugs.userId, userId)', '3 inTeam(db, userId, team)', '5 !(await isStaff(db, staffId))']);
  expect(all[0]!.text).toContain('and(eq(mugs.id, id), undefined, inTeam(db, userId, team))');
  expect(all[2]!.text).toContain('if (false) throw');
});
