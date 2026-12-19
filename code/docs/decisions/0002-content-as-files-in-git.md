# 0002: Content as files in git; no CMS or database

**Context.** A small studio site, edited by a few people and by agents. A CMS database adds hosting, backups and a
second source of truth.

**Decision.** Content lives in `content/` as JSON and MDX, validated by schemas and checks on every pull request.
Shared facts (`meta.json`, `shared/`) are kept apart from translated prose. Editors use an agent, the files, or
a git-backed form editor (Pages CMS, self-hosted) that commits to a content branch.

**Consequences.** Every change is reviewable and reversible. Non-technical editing depends on the form editor
trial; MDX bodies stay with agents and developers.
