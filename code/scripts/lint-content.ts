// Content lint: MDX allow-list, no raw HTML in Markdown, typography in every prose string.
// Standalone on purpose: parses with the MDX reference parser, independent of Astro's Markdown processor.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, basename } from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { mdxFromMarkdown } from 'mdast-util-mdx';
import { mdxjs } from 'micromark-extension-mdxjs';
import { parse as parseYaml } from 'yaml';
import { typographyIssues } from '../lib/typography.ts';

export const ALLOWED_COMPONENTS: Record<string, { media?: string[]; mediaList?: string[]; scene?: string[] }> = {
  Gallery: { mediaList: ['ids'] },
  MediaPair: { media: ['left', 'right'] },
  Video: { media: ['id'] },
  Scene: { scene: ['id'], media: ['media'] },
  Quote: {},
};

type Problem = { file: string; line: number; message: string };
type Node = { type: string; value?: string; name?: string | null; attributes?: any[]; children?: Node[]; position?: { start: { line: number } }; data?: any };

const root = process.cwd();
const problems: Problem[] = [];
const contentDir = join(root, 'content');
const mediaIds = new Set<string>(
  existsSync(join(contentDir, 'media.json')) ? JSON.parse(readFileSync(join(contentDir, 'media.json'), 'utf8')).items.map((m: { id: string }) => m.id) : [],
);
const locales: string[] = JSON.parse(readFileSync(join(contentDir, 'site.json'), 'utf8')).locales;
const sceneExists = (id: string) => existsSync(join(root, 'scenes', id, 'scene.json'));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function visit(node: Node, fn: (n: Node) => void) {
  fn(node);
  for (const c of node.children ?? []) visit(c, fn);
}

function literalValue(attr: any): unknown {
  if (attr.value == null || typeof attr.value === 'string') return attr.value;
  const estree = attr.value.data?.estree;
  const expr = estree?.body?.[0]?.expression;
  if (expr?.type === 'Literal') return expr.value;
  if (expr?.type === 'ArrayExpression' && expr.elements.every((e: any) => e?.type === 'Literal')) return expr.elements.map((e: any) => e.value);
  return Symbol.for('expression');
}

function lintProse(text: string, locale: string, file: string, line: number) {
  for (const t of typographyIssues(text, locale)) problems.push({ file, line, message: t.message });
}

function lintStrings(value: unknown, locale: string, file: string, path: string) {
  if (typeof value === 'string') {
    if (['sourceHash', 'origin'].includes(path.split('.').pop()!)) return;
    for (const t of typographyIssues(value, locale)) problems.push({ file, line: 0, message: `${path}: ${t.message}` });
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => lintStrings(v, locale, file, `${path}[${i}]`));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) lintStrings(v, locales.includes(k) ? k : locale, file, path ? `${path}.${k}` : k);
  }
}

function lintBody(file: string, source: string, locale: string) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source);
  const offset = fm ? fm[0].split('\n').length - 1 : 0;
  if (fm) {
    try {
      lintStrings(parseYaml(fm[1]), locale, file, 'frontmatter');
    } catch (e) {
      problems.push({ file, line: 1, message: `frontmatter is not valid YAML (quote values that contain ": "): ${(e as Error).message.split('\n')[0]}` });
    }
  }
  const body = fm ? source.slice(fm[0].length) : source;
  const isMdx = file.endsWith('.mdx');
  let tree: Node;
  try {
    tree = (isMdx ? fromMarkdown(body, { extensions: [mdxjs()], mdastExtensions: [mdxFromMarkdown()] }) : fromMarkdown(body)) as Node;
  } catch (e) {
    problems.push({ file, line: offset + ((e as any).line ?? 0), message: `MDX does not parse: ${(e as Error).message}` });
    return;
  }
  visit(tree, (n) => {
    const line = offset + (n.position?.start.line ?? 0);
    switch (n.type) {
      case 'mdxjsEsm':
        problems.push({ file, line, message: 'import/export statements are not allowed in content MDX' });
        break;
      case 'mdxFlowExpression':
      case 'mdxTextExpression':
        problems.push({ file, line, message: 'JavaScript expressions are not allowed in content MDX' });
        break;
      case 'html':
        problems.push({ file, line, message: 'raw HTML is not allowed in Markdown bodies' });
        break;
      case 'mdxJsxFlowElement':
      case 'mdxJsxTextElement': {
        const name = n.name ?? '(fragment)';
        const rule = ALLOWED_COMPONENTS[name];
        if (!rule) {
          problems.push({ file, line, message: name === 'script' ? 'raw <script> is not allowed' : `unknown component <${name}>; allowed: ${Object.keys(ALLOWED_COMPONENTS).join(', ')}` });
          break;
        }
        for (const attr of n.attributes ?? []) {
          if (attr.type !== 'mdxJsxAttribute') { problems.push({ file, line, message: `<${name}>: spread attributes are not allowed` }); continue; }
          if (/^on/i.test(attr.name)) { problems.push({ file, line, message: `<${name}>: inline event handler ${attr.name} is not allowed` }); continue; }
          const v = literalValue(attr);
          if (v === Symbol.for('expression')) { problems.push({ file, line, message: `<${name} ${attr.name}>: only string or string-array values are allowed` }); continue; }
          const ids = rule.mediaList?.includes(attr.name) ? (v as string[]) : rule.media?.includes(attr.name) ? [v as string] : [];
          for (const id of ids) if (!mediaIds.has(id)) problems.push({ file, line, message: `unresolved media id "${id}" in <${name}>` });
          if (rule.scene?.includes(attr.name) && !sceneExists(String(v))) problems.push({ file, line, message: `unknown scene id "${v}" in <${name}>` });
        }
        break;
      }
      case 'text':
        lintProse(n.value ?? '', locale, file, line);
        break;
    }
  });
}

for (const file of walk(contentDir)) {
  const rel = relative(root, file);
  const m = /^([a-z]{2})\.(mdx?|json)$/.exec(basename(file));
  if (/\.mdx?$/.test(file)) {
    lintBody(rel, readFileSync(file, 'utf8'), m?.[1] ?? 'en');
  } else if (file.endsWith('.json')) {
    try {
      lintStrings(JSON.parse(readFileSync(file, 'utf8')), m?.[1] ?? 'en', rel, '');
    } catch {
      /* invalid JSON is reported by check-content */
    }
  }
}

if (problems.length) {
  for (const p of problems) console.error(`${p.file}${p.line ? `:${p.line}` : ''}  ${p.message}`);
  console.error(`\ncontent lint: ${problems.length} problem(s)`);
  process.exit(1);
}
console.log('content lint: ok');
