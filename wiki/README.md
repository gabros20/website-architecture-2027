# Wiki

What we learned, what we decided because of it, and what each release changed. Written for people and agents: every page opens with its conclusion.

| Page | Read it to | Updated |
| --- | --- | --- |
| [releases](releases.md) | See each version with its numbers, and the research behind it | 2026-12-30 |
| [decisions](decisions.md) | Know why something is the way it is, before changing it | 2026-12-30 |
| [stacks](topics/stacks.md) | Compare frameworks and pick one | 2026-12-23 |
| [fast-checks](topics/fast-checks.md) | Make tests and pipelines faster | 2026-12-22 |
| [hosting-security](topics/hosting-security.md) | Host on a platform or a server, safely | 2026-12-23 |
| [agent-files](topics/agent-files.md) | Write files agents read: AGENTS.md, skills, DESIGN.md, this wiki | 2026-12-22 |
| [sources](sources.md) | Check where a claim comes from | 2026-12-22 |

Longer research has pages of its own: [the AI templates](../docs/research/ai/README.md), [blocks, and how to build on them](../docs/blocks.md) with [the research behind it](../docs/building-blocks.md), [the review by Astra with what we found true](../docs/research/review-by-astra-2026-12-31.md), [forms, images and video](../docs/forms-and-media.md), [selling](../docs/selling.md) with [its notes](../docs/research/selling/README.md), [fluid sizing](../docs/research/fluid-sizing.md), [motion](../docs/research/motion-orchestration.md), [3D scroll benchmark](../docs/benchmarks/3d-scroll.md), and the [spec behind 2-astro-vanilla](../docs/architecture-final.md).

## How it works

1. **Find.** Read this table, open one page. Follow `S12` to [sources](sources.md) and `D3` to [decisions](decisions.md).
2. **Add research.** Put each source in `sources.md` with the date you read it. Change the topic page it affects. Start a new topic only when no page fits.
3. **Say how sure we are.** `measured` means we ran it here. `reported` means the source says so. `opinion` is a judgement.
4. **Contradictions stay visible.** Write both claims and which one we follow. Do not silently replace the old one.
5. **Decide.** A choice that affects a template gets the next `D` number. A reversed decision stays, marked with the one that replaced it.
6. **Release.** A new template version gets an entry in `releases.md`: what changed, which research led to it, the numbers before and after.

`bun run check` fails on a dead link, a page missing from this table, a missing date, and an `S` or `D` number that does not exist.

The step-by-step history (attempts, failures, reasons) is in the shared project log, [`.agents/PROJECT_CONTEXT.jsonl`](../.agents/PROJECT_CONTEXT.jsonl). It only grows, and agents read a short extract with `ctx context` instead of the file.
