interface ImportMetaEnv {
  /** Where the reservation form posts. */
  readonly PUBLIC_RESERVATIONS_URL?: string;
  /** "true" in a build without a backend. The form then says that nothing was sent. */
  readonly PUBLIC_SAMPLE_DATA?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
