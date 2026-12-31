import { expect, test } from 'bun:test';
import { type Board, columns, missing, move, type State, wrong, written } from './tasks.ts';

const task = (id: string, state: State = 'todo', after?: string[]) => ({ id, title: `Task ${id}`, size: 'S' as const, state, ...(after && { after }), ...(['todo', 'doing'].includes(state) ? {} : { note: 'why' }) });
const board = (...tasks: ReturnType<typeof task>[]): Board => ({ milestones: ['1', '2'].map((id) => ({ id, title: `Milestone ${id}`, groups: [{ tasks: tasks.filter((one) => one.id.startsWith(`${id}.`)) }] })) });

test('a task is next only when what it waits for is built', () => {
  const all = board(task('1.1'), task('1.2', 'todo', ['1.1']), task('2.1', 'todo', ['1']));
  expect(columns(all).next.map(({ id }) => id)).toEqual(['1.1']);
  expect(move(all, '1.2', 'doing', '', '2027-01-01')).toContain('has to wait for 1.1');
  const built = board(task('1.1', 'built'), task('1.2', 'todo', ['1.1']), task('2.1', 'todo', ['1']));
  expect(columns(built).next.map(({ id }) => id)).toEqual(['1.2']);
  expect(missing(columns(built).all, built.milestones[1]!.groups[0]!.tasks[0]!)).toEqual(['1']);
});

test('nothing is done without a word about the proof', () => {
  expect(move(board(task('1.1')), '1.1', 'done', '', '2027-01-01')).toContain("doesn't say why");
  const all = board(task('1.1'));
  expect(move(all, '1.1', 'done', 'abc1234, the test passes', '2027-01-01')).toBeNull();
  expect(written(all)).toContain('☑ **1.1 Task 1.1.** (S) *Done, 2027-01-01:* abc1234, the test passes');
});

test('mistakes in the cards are found', () => {
  expect(wrong(board(task('1.1'), task('1.1')))[0]).toContain('twice');
  expect(wrong(board(task('1.1', 'todo', ['1.9'])))[0]).toContain("isn't there");
  expect(wrong(board(task('1.1', 'todo', ['1.2']), task('1.2', 'todo', ['1.1'])))[0]).toContain('1.1 → 1.2 → 1.1');
  expect(wrong(board(...['1.1', '1.2', '1.3', '1.4'].map((id) => task(id, 'doing'))))[0]).toContain('4 tasks at once');
  expect(move(board(task('1.1')), '1.1', 'finished', '', '')).toContain('There is no column');
});
