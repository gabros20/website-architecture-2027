// Reference checks: every id a content file names must exist. Plain ids, not Astro's reference(),
// so the same check runs in pnpm check without a build.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Content, Issue } from './content.ts';
import type { RouteMap } from './routes.ts';
import { hasRoute } from './routes.ts';

export function checkRefs(content: Content, routes: RouteMap): Issue[] {
  const issues: Issue[] = [];
  const err = (file: string, message: string) => issues.push({ level: 'error', file, message });
  const media = new Set(content.media.items.map((m) => m.id));
  const clients = new Set(content.clients.items.map((c) => c.id));
  const services = new Set(content.services.items.map((s) => s.id));
  const ctas = new Set(content.ctas.items.map((c) => c.id));
  const works = new Set(content.works.map((w) => w.id));
  const sceneExists = (id: string) => existsSync(join(content.root, 'scenes', id, 'scene.json'));

  if (!media.has(content.site.share)) err('content/site.json', `unresolved media id "${content.site.share}" (share)`);

  for (const w of content.works) {
    const file = `${w.dir}/meta.json`;
    if (w.meta.client && !clients.has(w.meta.client)) err(file, `unknown client id "${w.meta.client}"`);
    for (const s of w.meta.services ?? []) if (!services.has(s)) err(file, `unknown service id "${s}"`);
    if (w.meta.cover && !media.has(w.meta.cover)) err(file, `unresolved media id "${w.meta.cover}" (cover)`);
    if (w.meta.scene && !sceneExists(w.meta.scene)) err(file, `unknown scene id "${w.meta.scene}"`);
  }

  for (const page of content.pages) {
    for (const [locale, p] of Object.entries(page.locales)) {
      for (const s of p.sections) {
        if (s.type === 'hero' && s.scene) {
          if (!sceneExists(s.scene.id)) err(p.file, `section "${s.id}": unknown scene id "${s.scene.id}"`);
          if (s.scene.media && !media.has(s.scene.media)) err(p.file, `section "${s.id}": unresolved media id "${s.scene.media}"`);
        }
        if (s.type === 'photograph' && !media.has(s.media)) err(p.file, `section "${s.id}": unresolved media id "${s.media}"`);
        if (s.type === 'gallery') for (const id of s.media) if (!media.has(id)) err(p.file, `section "${s.id}": unresolved media id "${id}"`);
        if (s.type === 'cta' && !ctas.has(s.cta)) err(p.file, `section "${s.id}": unknown CTA id "${s.cta}"`);
        for (const route of s.type === 'ledger' ? s.rows.flatMap((r) => (r.to ? [r.to] : [])) : (s.type === 'compare' || s.type === 'text' || s.type === 'path') && s.more ? [s.more.route] : []) {
          for (const l of routes.locales) if (!hasRoute(routes, route, l)) err(p.file, `section "${s.id}": route "${route}" has no public page in ${l}`);
        }
        if (s.type === 'rail') for (const step of s.steps) if (step.media && !media.has(step.media)) err(p.file, `section "${s.id}": unresolved media id "${step.media}"`);
        if (s.type === 'ladder') {
          for (const id of [...s.questions.map((q) => q.work), s.otherwise, ...s.rungs]) {
            if (!works.has(id)) err(p.file, `section "${s.id}": unknown work id "${id}"`);
            else if (!hasRoute(routes, `work:${id}`, locale)) err(p.file, `section "${s.id}": work "${id}" has no public page in ${locale}`);
          }
          for (const id of [...s.questions.map((q) => q.work), s.otherwise]) if (!s.rungs.includes(id)) err(p.file, `section "${s.id}": work "${id}" is not in rungs`);
        }
        if (s.type === 'featured-work') for (const id of s.works ?? []) if (!works.has(id)) err(p.file, `section "${s.id}": unknown work id "${id}"`);
        if (s.type === 'lab') {
          if (!media.has(s.media)) err(p.file, `section "${s.id}": unresolved media id "${s.media}"`);
          for (const e of s.effects) if (!sceneExists(e.scene)) err(p.file, `section "${s.id}": unknown scene id "${e.scene}"`);
        }
        if (s.type === 'path') {
          if (!sceneExists(s.scene)) err(p.file, `section "${s.id}": unknown scene id "${s.scene}"`);
          for (const step of s.steps) {
            if (!step.work) continue;
            if (!works.has(step.work)) err(p.file, `section "${s.id}": unknown work id "${step.work}"`);
            else if (!hasRoute(routes, `work:${step.work}`, locale)) err(p.file, `section "${s.id}": work "${step.work}" has no public page in ${locale}`);
          }
        }
      }
      void locale;
    }
  }

  const links: Array<{ file: string; route: string }> = [
    ...content.nav.items.map((i) => ({ file: 'content/shared/nav.json', route: i.route })),
    ...content.footer.links.flatMap((i) => ('route' in i ? [{ file: 'content/shared/footer.json', route: i.route }] : [])),
    ...content.ctas.items.map((i) => ({ file: 'content/shared/ctas.json', route: i.route })),
  ];
  for (const { file, route } of links) {
    for (const locale of routes.locales) {
      if (!hasRoute(routes, route, locale)) err(file, `route "${route}" has no public page in ${locale}`);
    }
  }
  return issues;
}
