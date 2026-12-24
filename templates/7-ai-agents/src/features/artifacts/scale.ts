import type { Chart } from "./artifact.ts";

type Values = Chart["series"][number]["values"];

/** The smallest and the largest number. Bars always begin at zero, or their length would lie. A line begins there too,
 * unless that would press it flat. */
export function between(series: { values: Values }[], bars: boolean): [low: number, high: number] {
  const all = series.flatMap((s) => s.values.filter((value) => value !== null));
  const [least, most] = [
    all.reduce((a, b) => Math.min(a, b), Infinity),
    all.reduce((a, b) => Math.max(a, b), -Infinity),
  ];
  if (!all.length) return [0, 1];
  const low = bars || (least > 0 && least < most / 2) ? Math.min(0, least) : least;
  const high = bars || (most < 0 && most > least / 2) ? Math.max(0, most) : most;
  return low === high ? [low, low + (Math.abs(low) || 1)] : [low, high];
}

/** Round numbers for the axis, evenly apart, around everything there is. */
export function scale(low: number, high: number) {
  const rough = (high - low) / 4;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * ten).find((n) => n >= rough * 0.999)!;
  const first = Math.floor(low / step);
  const count = Math.max(1, Math.ceil(high / step) - first) + 1;
  // 0.1 + 0.2 is 0.30000000000000004.
  return Array.from({ length: count }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

/** A line stops where a value is unknown and goes on after it. */
export function parts(values: Values) {
  const all: [place: number, value: number][][] = [];
  for (const [i, value] of values.entries())
    if (value !== null) {
      if (i === 0 || values[i - 1] === null) all.push([]);
      all.at(-1)!.push([i, value]);
    }
  return all;
}

/** Which labels fit below a line on a phone, evenly spread. The first and the last always stay. */
export function shownLabels(labels: string[]) {
  const last = labels.length - 1;
  const longest = labels.reduce((most, label) => Math.max(most, label.length), 0);
  const room = Math.min(8, Math.max(2, Math.floor(36 / (longest + 2))));
  const step = Math.max(1, Math.ceil(last / (room - 1)));
  const places = labels.flatMap((_, i) => (i % step === 0 && last - i >= step ? [i] : []));
  return last > 0 ? [...places, last] : [0];
}
