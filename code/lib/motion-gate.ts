// The motion gate (motion/gate.js) as the exact string the layout writes inline first in <head>, and its CSP
// hash for astro.config.ts. Read from the project root, so the browser file stays the one source.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from './csp.ts';

const source = readFileSync(join(process.cwd(), 'motion/gate.js'), 'utf8');
const start = source.search(/^\(\(\) => \{$/m); // the line that opens the script, after the header comment
if (start < 0) throw new Error('motion/gate.js: expected a line "(() => {" opening the script after its header comment');

/** The script without its header comment (the doc stays in the file). */
export const motionGate = source.slice(start).trim();

export const motionGateHash = sha256(motionGate);

export type ArrivalMode = 'leave-enter' | 'crossfade';
