// The page-level motion state that motion/gate.js puts on window. Read it through motion/arrival.js.
interface SiteMotion {
  /** Resolves once the page is shown and any view transition has finished. */
  arrival: Promise<void>;
  /** load: fresh visit or reload · site: a link on this site · history: back or forward. */
  kind: 'load' | 'site' | 'history';
  /** leave-enter: the old page fades out, then entrances run · crossfade: in-site clicks only cross-fade. */
  mode: 'leave-enter' | 'crossfade';
  /** false under reduced motion: nothing is hidden and nothing waits. */
  motion: boolean;
}

interface Window {
  siteMotion?: SiteMotion;
}
