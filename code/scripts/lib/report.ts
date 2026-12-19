// Shared output for CLI scripts: one line per issue, file first, so people and agents can jump to it.
import type { Issue } from '../../lib/content.ts';

export function printIssues(title: string, issues: Issue[]): { errors: number; warnings: number } {
  const errors = issues.filter((i) => i.level === 'error').length;
  const warnings = issues.length - errors;
  for (const i of issues) console.log(`${i.level === 'error' ? '✖' : '⚠'} ${i.file}: ${i.message}`);
  console.log(`${errors ? '✖' : '✔'} ${title}: ${errors} error(s), ${warnings} warning(s)`);
  return { errors, warnings };
}
