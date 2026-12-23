// Settings that pages may read, from .env or the host. Only names that start with PUBLIC_ reach the browser.
interface ImportMetaEnv {
  readonly SITE_URL?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
