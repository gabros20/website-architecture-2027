// node scripts/calm.ts [minutes]: waits until this machine has room to measure speed, at most 5 minutes.
// Other programs make every page look slow. It never fails: what comes next measures and decides.
import { availableParallelism, loadavg } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const limit = availableParallelism() * 1.5;
const end = Date.now() + Number(process.argv[2] ?? 5) * 60_000;
const load = () => loadavg()[0]!;

if (load() > limit) console.log(`! the machine is busy (load ${load().toFixed(0)}, calm is under ${limit.toFixed(0)}): waiting`);
while (load() > limit && Date.now() < end) await sleep(5000);
if (load() > limit) console.log(`! still busy (load ${load().toFixed(0)}): the next times can come out too slow`);
