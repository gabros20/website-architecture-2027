# The 2027 website stack for humans and AI agents

Designatives · Multilingual studio website · Decision brief · 17 December 2026

> **Use Astro to build the site from shared files. Give visitors plain HTML, CSS and only the JavaScript each page needs.**

A single HTML file works well for a design made with Claude. After launch, a routine change puts that approach to the test. If we add a link to the menu, how many files does someone have to review?

Imagine a portfolio with **20 pages in 3 languages**. Each of the 60 URLs needs the new link in the right language. Claude can edit 60 copies. With shared files, a person reviews one header template and three translated labels. The build generates the pages and a link checker verifies the result. The number of files alone cannot predict how long the review will take.

## How the four approaches compare

| Approach | Best use | Ongoing responsibility |
| --- | --- | --- |
| Plain HTML, CSS and JS | A prototype, small campaign or handoff. The file itself is the finished product. | Keep repeated markup, links, metadata and language variants consistent. |
| Vanilla + Vite | Bespoke pages with a few shared assets. Vite builds multiple HTML entry points and bundles assets. | Choose and connect templates, translation checks, image handling and content validation. |
| **Astro static + vanilla JS** | **The multilingual studio website.** Shared templates and validated files produce ordinary HTML with no required Astro UI runtime. | Maintain templates, translation relationships, verification and build dependencies. Rebuild to publish. |
| Next.js | React-based products and sites with significant app features. Static export is available too. | Maintain React conventions, client navigation data and any runtime for server features. Reconsider for a signed-in client portal. |

Other tools can share templates too. Astro already provides the parts we need for local content, multilingual routes and responsive images.

**Decision requested** — Approve a six-page pilot. Compare the same work in plain HTML and Astro before moving the live site.

## What changes for the team and the visitor?

Two sites can send identical HTML to a browser and take very different amounts of work to maintain. We can test editing effort and download size separately.

### How much does an optional 3D scene add?

Keep the contact page free of 3D code. On a case study, show a poster first and load the scene when the visitor chooses to explore it. Any of the four approaches can do this.

| Loading policy | Initial scripts | Ideal transfer time at 10 Mbps |
| --- | ---: | ---: |
| Load the scene immediately | 525 KB | 420 ms |
| Wait for a click | 25 KB | 20 ms |

The example assumes 25 KB of essential scripts and a 500 KB scene. Deferring the scene saves 400 ms of initial transfer in this model. The scene still downloads on activation. Ideal transfer time in milliseconds equals decimal KB × 8 ÷ Mbps. The calculation excludes latency, caching, parsing and rendering.

### How we’ll check quality

These are pilot targets. We’ll measure the site during the trial.

- **90+ out of 100 for mobile performance.** Take the median of five cold Lighthouse runs and check scrolling on real phones.
- **100 out of 100 for automated accessibility.** Supplement Lighthouse with keyboard, screen reader and reduced motion checks.
- **0 KB of 3D code on contact.** Check downloads in Chrome, Safari and Firefox. Essential links and text must work without JavaScript or WebGL.

## How a person and an agent publish together

1. **Make a change.** A designer corrects a headline in Markdown or a local visual editor. An agent adds the shared navigation link and translates the label. Git records both changes.
2. **Build all language versions.** Astro combines the layouts and local content. Engineering checks for missing labels, broken links and incorrect language switches.
3. **Review the result.** Design and language reviewers inspect both previews alongside the source changes. Check wording, image crops, motion and keyboard behavior.
4. **Publish and verify.** The release lead publishes the approved files to a static host. Keep the previous build and its images so the team can restore them together.

## What would justify switching?

Build a homepage, a case study and a contact page in English and Hungarian. Use identical assets and effects in plain HTML and Astro. Keep the current site live.

Record setup separately from editing and review time. Break a required translation on purpose. Test a real iPhone and Android phone. Restore an earlier release.

**What if we change tools later?** Markdown, media, CSS and animation modules can move. Templates, image helpers and route generation will need rewriting. Run the same scene in both versions without changing its code.

> **Move ahead if review gets easier, the site meets its performance targets and rollback works. Otherwise, keep the simpler HTML workflow.**

## Evidence and further reading

[Lee Robinson’s Cursor migration](https://leerob.com/agents) documents file-based content and agent editing. [6G Studio’s case study](https://tympanus.net/codrops/2026/12/04/6g-studio-portfolio/) documents a small Vite stack with sophisticated 3D. Neither provides a controlled comparison of our choices. No performance scores or migration savings have been measured for this studio.

[Astro components](https://docs.astro.build/en/basics/astro-components/) · [Content validation](https://docs.astro.build/en/guides/content-collections/) · [Multilingual routing](https://docs.astro.build/en/guides/internationalization/) · [Vite multi-page builds](https://vite.dev/guide/build.html) · [Next.js static exports](https://nextjs.org/docs/app/guides/static-exports) · [Next.js rendering](https://nextjs.org/docs/app/getting-started/server-and-client-components) · [Google localized URLs](https://developers.google.com/search/docs/specialty/international/localized-versions) · [Lighthouse performance](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring) · [Accessibility scoring](https://developer.chrome.com/docs/lighthouse/accessibility/scoring) · [Web Vitals](https://web.dev/articles/vitals)
