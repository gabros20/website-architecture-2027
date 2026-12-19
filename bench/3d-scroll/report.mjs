import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

process.chdir(import.meta.dirname);
const load = name => JSON.parse(readFileSync('results/' + name + '.json'));
const env = load('environment'), lh = load('lighthouse'), runs = load('playwright');
const n = env.runs;
assert(n >= 5 && lh.length === 4*n && runs.length === 4*n);
const stacks = ['astro', 'next'];
const labels = ['Astro + OGL', 'Next + R3F'];
const presets = ['mobile', 'desktop'];
const rates = [1, 4];
const kinds = ['js', 'html', 'css', 'model', 'textures', 'poster', 'fonts', 'all'];
const kindsLabel = ['JS', 'HTML', 'CSS', 'GLB', 'Texture', 'Poster', 'Font', 'Total'];
const metrics = ['score', 'lcp', 'tbt', 'cls', 'si', 'fcp'];
const titles = ['Performance / 100', 'LCP · ms', 'TBT · ms', 'CLS', 'Speed Index · ms', 'FCP · ms'];
const stats = ['p50', 'p95', 'p99', 'dropped', 'longFrames', 'longTasks', 'draws', 'scriptMs', 'heapMiB'];
const statsLabel = ['p50 · ms', 'p95 · ms', 'p99 · ms', 'Missed slots', 'Frames >50 ms', 'Long tasks', 'Model draws', 'Script · ms', 'Heap · MiB'];
const series = (rows, get) => stacks.map(stack => {
  const values = rows.filter(r => r.stack === stack).map(get).sort((a,b) => a-b);
  assert(values.length >= n && values.every(Number.isFinite));
  const mid = Math.floor(values.length/2);
  return { low: values[0], high: values.at(-1), median: (values[mid] + values[values.length-1-mid])/2 };
});
const audit = (preset, metric) => series(lh.filter(r => r.preset === preset), r => r.metrics[metric]);
const runtime = (rate, metric) => series(runs.filter(r => r.rate === rate), r => r.stats[metric]);
const first = series(runs, r => r.first);
const size = (kind, key='transfer') => series(runs, r => {
  const items = Object.entries(r.totals).filter(([id]) => id === kind || kind === 'all');
  return items.reduce((sum,[,row]) => sum + row[key],0) / (key === 'requests' ? 1 : 1024);
});
const fmt = (v, d=0) => v.toLocaleString('en-US', { minimumFractionDigits:d, maximumFractionDigits:d });
const med = (pair,d=0) => pair.map(s => fmt(s.median,d));
const precision = m => m === 'cls' ? 3 : m === 'tbt' ? 1 : 0;
const spread = (s,d) => fmt(s.median,d) + ' (' + fmt(s.low,d) + '–' + fmt(s.high,d) + ')';
const fixed = ['p50','p95','p99','scriptMs','heapMiB'];
const quality = presets.map(p => metrics.map((m,i) => [titles[i], ...audit(p,m).map(s => spread(s, precision(m)))]));
const scroll = rates.map(rate => stats.map((m,i) => [statsLabel[i], ...med(runtime(rate,m), fixed.includes(m) ? 1 : 0)]));
const loading = kinds.map((k,i) => [kindsLabel[i], ...stacks.map((_,j) =>
  [med(size(k,'requests'))[j], med(size(k),1)[j], med(size(k,'decoded'),1)[j]].join(' / '))]);
const [a,b] = med(first);
const [ja,jb] = med(size('js'),1);
const [ra,rb] = med(size('all','requests'));
const mobileLcp = audit('mobile','lcp');
const [la,lb] = med(mobileLcp);
const [rangeA, rangeB] = mobileLcp.map(s => fmt(s.high - s.low, 1));
const lead = `The first model draw took ${a} ms with Astro and ${b} ms with Next. The complete page transferred ${ja} KiB of JavaScript with OGL and ${jb} KiB with React Three Fiber.`;
const [fa,fb] = med(audit('mobile','fcp'));
const [na,nb] = med(runtime(1,'p95'),1);
const [da,db] = stacks.map(stack => runs.filter(r => r.stack === stack).reduce((sum,r) => sum + r.stats.dropped, 0));
const paint = fa === fb ? `Both reached first contentful paint at ${fa} ms on mobile.` :
  `Mobile FCP was ${fa} ms for Astro and ${fb} ms for Next.`;
const trade = `Next made ${rb} requests to Astro’s ${ra}. ${paint} Mobile LCP was ${la} ms for Astro and ${lb} ms for Next. The spread between fastest and slowest runs was ${rangeA} ms for Astro and ${rangeB} ms for Next. The poster can paint well before the model is ready.`;
const [pa,pb] = med(runtime(4,'p95'),1);
const [sa,sb] = med(runtime(4,'scriptMs'),1);
const pacing = new Set([pa,pb,na,nb]).size === 1 ?
  `Both stacks held a p95 frame interval of ${pa} ms at native speed and at 4× CPU slowdown.` :
  `The p95 frame interval was ${na} ms for Astro and ${nb} ms for Next at native speed, then ${pa} ms and ${pb} ms at 4× CPU slowdown.`;
const missed = da + db === 0 ? `We detected no missed 60 Hz refresh slots across ${runs.length} scrolls.` :
  `Across ${runs.length} scrolls, Astro missed an estimated ${da} refresh slots and Next missed ${db}.`;
const steady = `${pacing} ${missed} At 4×, the browser spent ${sa} ms running scripts on Astro and ${sb} ms on Next during the five-second scroll.`;
const machine = `${env.cpu} · ${env.logicalCores} logical cores · ${fmt(env.ram/2**30,1)} GiB · ${env.platform === 'darwin' ? 'macOS' : env.platform} ${env.osVersion} ${env.arch} · Chromium ${env.browser} headless · ${env.renderer} · Node ${env.node}.`;
const versions = `Astro ${env.starterPackages.astro} and OGL ${env.starterPackages.ogl} versus Next.js ${env.nextPackages.next}, React ${env.nextPackages.react}, Three.js ${env.nextPackages.three}, Fiber ${env.nextPackages['@react-three/fiber']} and drei ${env.nextPackages['@react-three/drei']}. Both use GSAP ${env.nextPackages.gsap}.`;
const method = [
  ['Subject', 'One English section at the top of an otherwise empty page. The same Inter file, CSS sources, copy, poster, 9,176 triangles, JPEG atlas, GLSL, antialiasing and DPR caps (1.5 below 768 px, 2 elsewhere). Native sticky over two viewport heights drives one revolution. Astro uses site-pin and its shared ticker. Next uses ScrollTrigger with a demand-driven Canvas and useGLTF.'],
  ['Serving', 'Production builds from the same HTTP/1.1 loopback server on separate ports. Brotli quality 11 for text and GLB, images and fonts as stored. Static export removes Next server latency and also excludes streaming and server-side optimisations. Alternating order, cold HTTP caches, one browser process. OS and driver caches can stay warm.'],
  ['Loading', `Lighthouse ${lh[0].lighthouseVersion} performance presets, ${n} runs per stack and preset, simulated throttling. Mobile uses 412 × 823, 150 ms RTT and 4× CPU. Desktop uses 1350 × 940, 40 ms RTT and 1× CPU. Separate native-speed Playwright loads (n = ${2*n} per stack) time navigation to the first submitted model draw, before presentation and fade. CDP transfer includes response headers. Resource Timing decoded bytes exclude headers and retain image and font encoding. Inline CSS and scripts count as HTML. The automatic empty favicon response is excluded.`],
  ['Runtime', `Playwright ${env.packages.playwright}, 1280 × 800 at DPR 1. Each load precedes one 5 s linear, rAF-driven 1,600 px scroll, n = ${n} per stack and rate. CDP slowdown starts after loading. Per-run nearest-rank rAF percentiles, then medians. Missed slots estimate skipped 60 Hz beats by rounding intervals. Draws count indexed WebGL submissions. Long frames exceed 50 ms. Long tasks come from PerformanceObserver. ScriptDuration is a CDP delta including the driver. Heap is JSHeapUsedSize at the end, without forced collection.`],
  ['Limits', 'This compares two implementations. Both presets use the same desktop GPU. Five observations describe this run and cannot establish how stable either stack is in the field. The fixed mesh reader favours Astro. Dynamic imports and Suspense can delay Next’s first draw, while the shared shader avoids the cost of a default PBR material. An rAF driver can slow with the page. One textured mesh and a full-screen MSAA canvas test first-load cost and scroll scheduling. They do not stress this GPU like complex scenes with multiple passes. Small differences near one 60 Hz refresh are within measurement noise. No real phones, touch latency, field data, CDN, physical network, GPU timings, power or thermal measurements.'],
];
const table = (heads, rows) => '<table><thead><tr>' + heads.map(h => '<th scope="col">'+h+'</th>').join('') +
  '</tr></thead><tbody>' + rows.map(([k,...cells]) => '<tr><th scope="row">'+k+'</th>'+cells.map(c => '<td>'+c+'</td>').join('')+'</tr>').join('') + '</tbody></table>';
function bars(title, pair, unit, decimals=0) {
  const max = Math.max(...pair.map(s => s.median), 1);
  return `<figure><figcaption>${title}</figcaption><svg role="img" aria-label="${title}, ${labels.map((l,i)=>l+' '+fmt(pair[i].median,decimals)+' '+unit).join(', ')}" viewBox="0 0 448 122">${pair.map(({median},i) =>
    `<g transform="translate(0 ${i*62})"><text y="18">${labels[i]}</text><text x="298" y="18" font-weight="600">${fmt(median, decimals)} ${unit}</text><rect y="30" width="${(438*median/max).toFixed(2)}" height="13" fill="${i?'currentColor':'var(--red)'}"/></g>`).join('')}</svg></figure>`;
}
const asset = readFileSync('../../code/public/iv/poster.webp').toString('base64');
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ív / A scroll-driven 3D benchmark</title>
<style>
:root{--red:#cf3015;--ink:#121212;color:var(--ink);background:#fff;font:16px/1.38 "Helvetica Neue",Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}
*{box-sizing:border-box;margin:0}body{max-width:1480px;padding:0 4vw;margin:auto}
header,section,footer,.hero{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:1.6vw;border-top:2px solid;padding:1.4rem 0 4rem}
header{margin-top:1.5rem;line-height:1.1;font-weight:600;letter-spacing:-.03em;padding-bottom:1.5rem}
header span:first-child,.rail{grid-column:span 4}header span:nth-child(2){grid-column:span 5}header span:last-child{grid-column:span 3}
.hero{border:0;align-items:center;padding:1vw 0 3vw}.hero div{grid-column:span 7}.hero img{grid-column:span 5;width:100%;height:auto}
h1,h2,h3,figcaption{font-weight:550;letter-spacing:-.055em;line-height:1.01}
h1{font-size:clamp(3rem,7.8vw,7.5rem);letter-spacing:-.075em;line-height:.94}
h2{font-size:clamp(2rem,4vw,4rem);max-width:10ch}h3,figcaption{font-size:clamp(1.34rem,2.2vw,2rem);margin-bottom:1rem}
p{max-width:62ch;letter-spacing:-.015em}.intro{font-size:clamp(1.15rem,1.8vw,1.7rem);line-height:1.21;letter-spacing:-.035em;margin-top:2rem;max-width:39ch}
b,.num{color:var(--red)}.num{font-weight:600;display:block;margin-bottom:1.5rem}
.rail p,small{display:block;font-size:.925rem;margin:1.25rem 1rem 0 0;max-width:34ch}
.content{grid-column:span 8}.charts{display:grid;grid-template-columns:1fr 1fr;gap:2vw;margin-bottom:2rem}
svg{display:block;width:100%;font-size:18px;letter-spacing:-.025em}table{width:100%;border-collapse:collapse;text-align:left;letter-spacing:-.025em}
th,td{font-weight:400;border-top:1px solid;padding:.52rem .25rem .52rem 0;vertical-align:top;width:34%}th:first-child{width:32%}
table:has(th:nth-child(5)) :is(th,td){width:18%}table:has(th:nth-child(5)) th:first-child{width:28%}
thead th{font-weight:600;border-top:2px solid}.content h3:not(:first-child),.content table+p{margin-top:2rem}
.note{display:grid;grid-template-columns:1fr 3fr;gap:1rem;border-top:1px solid;padding:1rem 0}.note h3{font-size:1.1rem}
footer{font-size:.875rem}footer p{grid-column:span 6}
@media(max-width:800px){body{padding:0 5vw}header{font-size:.82rem}section,.hero,footer{grid-template-columns:1fr;gap:1.5rem;padding-bottom:2rem}.hero{grid-template-columns:3fr 2fr}.hero div,.hero img,.rail,.content,footer p{grid-column:auto}.hero img{align-self:start}.hero h1{font-size:8vw}.intro{font-size:1rem;margin-top:1rem}.rail p{max-width:50ch}.num{margin-bottom:.55rem}h2{max-width:none}.note{grid-template-columns:1fr;gap:0}table{font-size:clamp(.72rem,2.25vw,1rem)}}
@media(max-width:530px){.hero{display:block}.hero h1{font-size:13.6vw}.hero img{width:70%;margin-left:15%}.charts{grid-template-columns:1fr;gap:1rem}th:first-child{width:25%}th,td{width:37.5%}header{font-size:.74rem}}
@media print{body{padding:0}section,table,figure,.note{break-inside:avoid}section{padding-bottom:1rem}*{print-color-adjust:exact}}
</style></head>
<body><header><span>Paperweight / Studies</span><span>WebGL 2 · Scroll performance</span><span>${env.started.slice(0,10)} / 01</span></header>
<main><div class="hero"><div><h1>One chair.<br>Two stacks<span style="color:var(--red)">.</span></h1><p class="intro">${lead}</p></div><img width="1200" height="1200" alt="Ív lounge chair with curved walnut back and vermilion cushion" src="data:image/webp;base64,${asset}"></div>
<section><div class="rail"><span class="num">01</span><h2>Cold load</h2><p>Medians of ${2*n} loads per stack. Each bar starts at zero. Each pair has its own scale.</p><p>Table entries give request count / transferred KiB / decoded KiB.</p></div>
<div class="content"><div class="charts">${bars('First 3D draw',first,'ms')}${bars('JavaScript transfer',size('js'),'KiB',1)}</div>${table(['Resource',...labels],loading)}
<p>First draw, median and range in ms · ${first.map((s,i)=>labels[i]+' '+spread(s,0)).join(' · ')}</p></div></section>
<section><div class="rail"><span class="num">02</span><h2>First paint</h2><p>Lighthouse simulated presets. Median (min–max), n = ${n} per stack and preset. Higher performance scores are better.</p><p>${trade}</p></div>
<div class="content">${quality.map((rows,i)=>'<h3>'+['Mobile','Desktop'][i]+'</h3>'+table(['Metric',...labels],rows)).join('')}</div></section>
<section><div class="rail"><span class="num">03</span><h2>In motion</h2><p>${steady}</p><p>Medians of ${n} runs per stack and CPU rate. Frame times are rAF intervals. Missed slots are estimates.</p></div>
<div class="content"><div class="charts">${bars('Script at 4×',runtime(4,'scriptMs'),'ms',1)}${bars('JS heap at 4×',runtime(4,'heapMiB'),'MiB',1)}</div>
${table(['Metric','Astro · 1×','Next · 1×','Astro · 4×','Next · 4×'],scroll[0].map((r,i)=>[...r,...scroll[1][i].slice(1)]))}</div></section>
<section><div class="rail"><span class="num">04</span><h2>Method</h2><p>${machine}</p><p>${versions}</p></div>
<div class="content">${method.map(([h,p])=>'<div class="note"><h3>'+h+'</h3><p>'+p+'</p></div>').join('')}</div></section></main>
<footer><p>Reproduce from the repository root with <code>pnpm --dir bench/3d-scroll bench</code>.</p><p>Per-run JSON and settings live in <code>bench/3d-scroll/results/</code>.</p></footer></body></html>`;
const mdTable = (h,rows) => [h,h.map(()=> '---'),...rows].map(r => '| '+r.join(' | ')+' |').join('\n');
const md = `# Ív · scroll-driven 3D

[Static report](3d-scroll.html) · [Run instructions](../../bench/3d-scroll/README.md) · [Raw JSON](../../bench/3d-scroll/results/)

${lead} ${trade}

## Lighthouse

Medians (min–max), n = ${n} per stack and preset. Times in ms. CLS is unitless.

${mdTable(['Preset','Stack','Score','LCP','TBT','CLS','Speed Index','FCP'],presets.flatMap((p,i)=>labels.map((l,j)=>[p,l,...quality[i].map(row=>row[j+1])])) )}

## Loading

Median requests / transferred KiB / decoded KiB, n = ${n*2} per stack. First draw in ms, median (min–max) · ${first.map((s,i)=>labels[i]+' '+spread(s,0)).join(' and ')}.

${mdTable(['Resource',...labels],loading)}

## Scroll

${steady} Medians, n = ${n} per cell.

${mdTable(['Metric','Astro · 1×','Next · 1×','Astro · 4×','Next · 4×'],scroll[0].map((r,i)=>[...r,...scroll[1][i].slice(1)]))}

## Method

${machine} ${versions}

${method.map(([,p])=>p).join('\n\n')}
`;
const out = '../../docs/benchmarks/';
mkdirSync(out, { recursive:true });
// The same numbers for the starter's preview-only page (/lab/benchmarks/3d-scroll/), which cannot read bench/.
const pair = (title, s, unit, decimals=0) => ({ title, unit, values: s.map(v => ({ value: v.median, text: fmt(v.median, decimals) })) });
const summary = {
  date: env.started.slice(0,10), n, labels, lead, trade, steady, machine, versions,
  bars: {
    load: [pair('First 3D draw', first, 'ms'), pair('JavaScript transfer', size('js'), 'KiB', 1)],
    motion: [pair('Script at 4×', runtime(4,'scriptMs'), 'ms', 1), pair('JS heap at 4×', runtime(4,'heapMiB'), 'MiB', 1)],
  },
  loading: { heads: ['Resource', ...labels], rows: loading },
  paint: presets.map((p,i) => ({ title: ['Mobile','Desktop'][i], heads: ['Metric', ...labels], rows: quality[i] })),
  scroll: { heads: ['Metric','Astro · 1×','Next · 1×','Astro · 4×','Next · 4×'], rows: scroll[0].map((r,i) => [...r, ...scroll[1][i].slice(1)]) },
  method,
};
const starterData = '../../code/src/lab/benchmarks/';
mkdirSync(starterData, { recursive: true });
writeFileSync(starterData + '3d-scroll.json', JSON.stringify(summary, null, 2) + '\n');
writeFileSync(out + '3d-scroll.md', md);
writeFileSync(out + '3d-scroll.html', html);
