// The board of docs/tasks.json, and the page docs/tasks.md that is written from it.
//   bun run tasks                         the board
//   bun run tasks show 1.9                one card
//   bun run tasks move 1.9 doing          another column. waiting, built, done and dropped want a reason or the proof
// A new card is written into the JSON by hand. `bun run tasks` then checks it and writes the page.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './lib.ts';

const [data, page] = [join(root, 'docs/tasks.json'), join(root, 'docs/tasks.md')];
const [START, END] = ['<!-- tasks:start, written by scripts/tasks.ts -->', '<!-- tasks:end -->'];
const STATES = ['todo', 'doing', 'waiting', 'built', 'done', 'dropped'] as const;
/** More than this at once, and nothing gets finished. */
const AT_ONCE = 3;

export type State = (typeof STATES)[number];
export interface Task {
  id: string; title: string; text?: string; proof?: string;
  /** Numbers in the review by Astra. */
  faults?: number[]; sure?: 'seen' | 'read' | 'not checked'; size: 'S' | 'M' | 'L';
  /** Other tasks, or a whole milestone ("1"), that have to be ready before. */
  after?: string[]; decision?: string;
  state: State; note?: string; changed?: string;
}
export interface Board { milestones: { id: string; title: string; about?: string; groups: { title?: string; tasks: Task[] }[]; release?: string }[] }

export const cards = (board: Board) => board.milestones.flatMap(({ groups }) => groups.flatMap(({ tasks }) => tasks));
const isOver = ({ state }: Task) => state === 'done' || state === 'dropped';
const goesOn = (task: Task) => isOver(task) || task.state === 'built';
const meant = (all: Task[], ref: string) => all.filter(({ id }) => id === ref || id.startsWith(`${ref}.`));
/** What a task still waits for. */
export const missing = (all: Task[], { after = [] }: Task) => after.filter((ref) => !meant(all, ref).every(goesOn));

/** What is wrong with the cards. */
export function wrong(board: Board): string[] {
  const all = cards(board);
  const errors: string[] = [];
  for (const [i, task] of all.entries()) {
    if (all.findIndex(({ id }) => id === task.id) !== i) errors.push(`${task.id} is there twice`);
    if (!board.milestones.some(({ id, groups }) => task.id.startsWith(`${id}.`) && groups.some(({ tasks }) => tasks.includes(task)))) errors.push(`${task.id} stands in another milestone`);
    if (!STATES.includes(task.state)) errors.push(`${task.id} has the unknown state "${task.state}"`);
    if (!['todo', 'doing'].includes(task.state) && !task.note) errors.push(`${task.id} is "${task.state}" and doesn't say why`);
    for (const ref of task.after ?? []) if (!meant(all, ref).length) errors.push(`${task.id} waits for ${ref}, which isn't there`);
    if (task.state !== 'todo' && task.state !== 'waiting' && task.state !== 'dropped' && missing(all, task).length) errors.push(`${task.id} has to wait for ${missing(all, task).join(', ')}`);
  }
  const doing = all.filter(({ state }) => state === 'doing');
  if (doing.length > AT_ONCE) errors.push(`${doing.length} tasks at once, ${AT_ONCE} are allowed: ${doing.map(({ id }) => id).join(', ')}`);
  const walk = (task: Task, way: string[]): string[] | null => {
    if (way.includes(task.id)) return [...way.slice(way.indexOf(task.id)), task.id];
    for (const next of (task.after ?? []).flatMap((ref) => meant(all, ref))) { const got = walk(next, [...way, task.id]); if (got) return got; }
    return null;
  };
  const round = all.map((task) => walk(task, [])).find(Boolean);
  if (round) errors.push(`These wait for each other: ${round.join(' → ')}`);
  return errors;
}

export function columns(board: Board) {
  const all = cards(board);
  const [of, todo] = [(state: State) => all.filter((task) => task.state === state), all.filter(({ state }) => state === 'todo')];
  const latest = (tasks: Task[]) => tasks.toSorted((a, b) => (b.changed ?? '').localeCompare(a.changed ?? ''));
  return { all, doing: of('doing'), waiting: of('waiting'), built: of('built'), done: latest(all.filter(isOver)), next: todo.filter((task) => !missing(all, task).length), later: todo.filter((task) => missing(all, task).length) };
}

const SIGN: Record<State, string> = { todo: '☐', doing: '▶', waiting: '⏸', built: '◐', done: '☑', dropped: '✗' };

export function written(board: Board) {
  const { all, doing, waiting, built, done, next } = columns(board);
  const list = (tasks: Task[], most: number) => tasks.slice(0, most).map(({ id, title }) => `**${id}** ${title}`).join('<br><br>') + (tasks.length > most ? `<br><br>and ${tasks.length - most} more` : '') || ' ';
  const row = ({ id, title, groups }: Board['milestones'][number]) => {
    const own = groups.flatMap(({ tasks }) => tasks);
    return `| ${id} | ${title} | ${own.filter(isOver).length} of ${own.length} | ${own.filter(({ state }) => state === 'built').length || ' '} |`;
  };
  const card = (task: Task) => {
    const facts = [task.faults?.map((n) => `#${n}`).join(', '), task.sure, task.size, task.after && `after ${task.after.join(', ')}`, task.decision && `decision ${task.decision}`].filter(Boolean).join(', ');
    const said = task.note && `*${task.state === 'todo' ? 'Note' : `${task.state[0]!.toUpperCase()}${task.state.slice(1)}`}${task.changed ? `, ${task.changed}` : ''}:* ${task.note}`;
    return `- ${SIGN[task.state]} **${task.id} ${task.title}.** ${[task.text, task.proof && `*Proof:* ${task.proof}`, `(${facts})`, said].filter(Boolean).join(' ')}`;
  };
  return [
    '## The board', '',
    `| Next (${next.length}) | Doing (${doing.length}) | Waiting for a person (${waiting.length}) | Built, not on main (${built.length}) | Done (${done.length} of ${all.length}) |`,
    '| --- | --- | --- | --- | --- |', `| ${list(next, 5)} | ${list(doing, 5)} | ${list(waiting, 5)} | ${list(built, 8)} | ${list(done, 5)} |`, '',
    '| | Milestone | Done | Built |', '| --- | --- | --- | --- |', ...board.milestones.map(row),
    ...board.milestones.flatMap(({ id, title, about, groups, release }) => ['', `## ${id}. ${title}`, ...(about ? ['', about] : []), ...groups.flatMap((group) => [...(group.title ? ['', `### ${group.title}`] : []), '', ...group.tasks.map(card)]), ...(release ? ['', `**Release:** ${release}`] : [])]),
  ].join('\n');
}

/** What is wrong, and the page as it should be when it isn't. */
export function look() {
  const board = JSON.parse(readFileSync(data, 'utf8')) as Board;
  const text = readFileSync(page, 'utf8');
  const errors = wrong(board).map((error) => `docs/tasks.json: ${error}`);
  if (text.split(START).length !== 2 || text.split(END).length !== 2) return { board, errors: [...errors, 'docs/tasks.md has lost the place for its board'], fresh: null };
  const right = `${text.split(START)[0]}${START}\n\n${written(board)}\n\n${END}${text.split(END)[1]}`;
  return { board, errors, fresh: right === text ? null : right };
}

/** Another column for one card. */
export function move(board: Board, id: string, to: string, note: string, today: string): string | null {
  const task = cards(board).find((one) => one.id === id);
  if (!task) return `There is no task ${id}`;
  if (!STATES.includes(to as State)) return `There is no column "${to}": ${STATES.join(', ')}`;
  Object.assign(task, { state: to, changed: today });
  if (note) task.note = note;
  else delete task.note;
  return wrong(board)[0] ?? null;
}

if (import.meta.main) {
  const [what = 'board', id = '', to = '', ...rest] = process.argv.slice(2);
  const { board, errors } = look();
  if (what === 'move') {
    const no = move(board, id, to, rest.join(' '), new Date().toLocaleDateString('sv'));
    if (no) { console.error(`✖ ${no}. Nothing was changed.`); process.exit(1); }
    writeFileSync(data, `${JSON.stringify(board, null, 2)}\n`);
  } else if (errors.length) {
    for (const error of errors) console.error(`✖ ${error}`);
    process.exit(1);
  }
  const { fresh } = look();
  if (fresh) writeFileSync(page, fresh);
  if (what === 'show') {
    const task = cards(board).find((one) => one.id === id);
    console.log(task ? JSON.stringify(task, null, 2) : `There is no task ${id}`);
    process.exit(task ? 0 : 1);
  }
  const { all, doing, waiting, built, done, next, later } = columns(board);
  const line = ({ id, title, size }: Task) => `  ${id.padEnd(5)} ${size}  ${title}`;
  for (const [name, tasks] of [['Doing', doing], ['Waiting for a person', waiting], ['Built, not on main', built], ['Next', next.slice(0, 8)]] as const) if (tasks.length) console.log(`${name}\n${tasks.map(line).join('\n')}\n`);
  console.log(`${done.length} of ${all.length} done, ${next.length} can start, ${later.length} wait for another`);
}
