# 0008: Media storage with immutable keys

**Decision.** Originals never go in git (guard). `pnpm media:push` stores each original under
`originals/<sha256-prefix>/<name>`, never overwrites a key, and records size, focal point and alt text per
language in `content/media.json`. The starter uses a local driver (`tests/fixtures/media-store/`); production
uses R2 behind the same command and `MEDIA_ORIGIN`.

**Consequences.** Rolling back to an earlier build renders with exactly the media it shipped with. Replacing an
image means a new key and a content change, which is reviewed like any other.
