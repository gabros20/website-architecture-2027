# 0003: Light-DOM custom elements for behaviour

**Context.** Behaviour is small (reveals, split headings, scenes) and must survive a framework change.

**Decision.** Behaviour is custom elements named `site-*`, light DOM only (no `attachShadow`, lint-enforced),
progressive: the content is in the HTML and readable without JavaScript.

**Consequences.** Global CSS and tokens style them directly; no hydration. Each element documents its
attributes, events, dependencies and reduced-motion behaviour at the top of its file.
