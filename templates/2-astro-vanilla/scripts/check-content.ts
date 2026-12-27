// pnpm check:content [--release]
// Schemas, references, slugs, structure parity, alt text, translation completeness and freshness.
// --release (or RELEASE=1) turns stale translations from warnings into errors, and a link to a draft leads nowhere.
import { loadContent } from '../lib/content.ts';
import { buildRoutes } from '../lib/routes.ts';
import { checkContent } from '../lib/checks.ts';
import { printIssues } from './lib/report.ts';

const release = process.argv.includes('--release') || process.env.RELEASE === '1';
const { content, issues } = loadContent(process.cwd());
if (content) issues.push(...checkContent(content, buildRoutes(content, { includeDrafts: !release }), { release }));
const { errors } = printIssues(`content${release ? ' (release mode)' : ''}`, issues);
process.exit(errors ? 1 : 0);
