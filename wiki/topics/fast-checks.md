---
title: Fast checks
updated: 2026-12-22
review: 2027-06-22
---

# Fast checks

**In short:** agents write code faster than pipelines test it, so waiting is the bottleneck. Run independent steps together, test only what a change touches, and look for the one slow test before buying hardware.

## What worked here (all measured on an 11-core Mac)

| Change | Before | After |
| --- | --- | --- |
| `2-astro-vanilla`: 32 "break it on purpose" cases, four at a time | about 90 s of work | 60 s |
| The one slow case tests the page it breaks, not all pages | 60 s | 12 s |
| `2-astro-vanilla`: the whole pipeline | 473 s | 212 s |
| `2-astro-vanilla`: 11 quick checks at the same time | 11 s of work | 6 s |
| Full gate of the five light templates, side by side | 60 s of work | 20 s |

## Rules

1. **Three speeds.** After every edit about a second (types, lint, unit). Before a push under a minute (build, browser). Everything in all browsers before a release.
2. **Test what the change reaches**, then everything before main (S1). Our gate picks templates by the files in the push.
3. **Give each test its own world.** Own data, own user, own dates, own address. Then tests can run together, and login limits can stay on.
4. **Never run a speed measurement beside something else.** Lighthouse runs alone.
5. **Measure before fixing.** One case out of 32 took 59 of 60 seconds.
6. **Break the code to test the check.** A check that never failed proves nothing.

## Traps we hit

- **Chromium is not enough.** Firefox showed an error on every page that Chromium kept quiet (D9).
- **A limit that reads 0.1 of 75 KB guards nothing.** The weight check of `3-astro-react-islands` did not see how Astro loads React. The real number is 59 KB. Look at what a passing check reports, not only at the tick.
- **Two builds writing to one cache** give random failures. Each copy of the project needs its own Astro cache.
- **One `2-astro-vanilla` run took 300 s instead of 220 s** while a disk scan ran beside it. Lighthouse explains about 28 s of the difference; the rest is not explained. Leave the machine alone while it measures.
- **Two runs of one template at once** fight for the same port.

## From others

- A team went from 40 to 2 minutes with faster machines, small clones and a cache from main (S2, reported).
- Useful targets: setup under 15 s, half of all pull requests under 1 minute, 95% under 2 (S1, reported).
- **A step that reads another step's report must wait for it.** `facts` ran beside `budgets` and passed with the report of an earlier run. It failed only once that old file was deleted (2026-12-22).
- **The gate tests a clean copy of the pushed commit** (`git worktree`, packages as copy-on-write clones). Work can go on during a push, and unfinished files cannot change the result.
- **A busy machine fails animation tests.** With other programs at a load of 74 on 11 cores, 4 of 334 tests timed out. The same tests passed with two workers, so the site tests use two when the load is high.
- **Test from a truly clean copy.** `3-astro-react-islands` failed its own lint in a new folder, because Astro had not written its types yet. Our folder always had them (2026-12-22).
