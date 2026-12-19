// Stylelint already parses both plain CSS and Astro style blocks. Deferred values can
// invalidate a declaration after the cascade, even with an earlier fallback.
import stylelint from 'stylelint';
import type { Declaration } from 'postcss';

const ruleName = 'site/guard-modern-values';
const container = /\dcq(?:[whib]|min|max)\b/i;
const viewport = /\d[sld]v(?:[whib]|min|max)\b/i;
const colour = /\boklch\(/i;

function guarded(decl: Declaration, feature: RegExp) {
  for (let p = decl.parent; p && p.type !== 'root'; p = p.parent) {
    if (p.type !== 'atrule') continue;
    if (p.name === 'container' && feature === container && /width|height|inline-size|block-size/.test(p.params)) return true;
    if (p.name !== 'supports' || /\b(not|or)\b/i.test(p.params)) continue;
    if (feature.test(p.params)) return true;
    // View timelines shipped after both unit families in all target engines.
    if (feature !== colour && /animation-timeline:\s*view\(/.test(p.params)) return true;
  }
  return false;
}

const rule: stylelint.RuleBase = () => (root, result) => {
  root.walkDecls((decl) => {
    if (!decl.prop.startsWith('--') && !/\bvar\(/i.test(decl.value)) return;
    for (const feature of [container, viewport, colour]) {
      if (!feature.test(decl.value) || guarded(decl, feature)) continue;
      stylelint.utils.report({ ruleName, result, node: decl,
        message: `Guard ${decl.prop}: ${decl.value} with a matching @supports or size @container after a usable base` });
      break;
    }
  });
};

export default stylelint.createPlugin(ruleName, Object.assign(rule, { ruleName, messages: {} }));
