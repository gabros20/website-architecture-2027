# 0007: Hosting

**Status.** Open: to be decided before cutover.

**Constraints.** Static files with `_redirects` and `_headers`; per-language 404 served with HTTP 404; an EU
region for the media bucket; deployments publish the artifact CI tested, never a fresh build.

**Default candidate.** Cloudflare Workers static assets (the `cf` CLI), media in R2 with EU jurisdiction. The
CI `deploy` job is a placeholder until this record is accepted.
