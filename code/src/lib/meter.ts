// The words <site-meter> writes next to its numbers, from content/i18n. Passed as one data attribute, so the
// element (elements/site-meter.js) holds no copy and a translation never needs a code change.
import { t } from './site.ts';

export const meterLabels = (locale: string) => JSON.stringify({
  cached: t(locale, 'meterCached'),
  unreported: t(locale, 'meterFilesNotReported'),
  notReported: t(locale, 'meterNotReported'),
  network: t(locale, 'meterOverNetwork'),
  already: t(locale, 'meterAlreadyLoaded'),
  notLoaded: t(locale, 'meterNotLoaded'),
  reduced: t(locale, 'meterReducedMotion'),
  noWebgl: t(locale, 'meterNoWebgl'),
  afterPaint: t(locale, 'meterAfterPaint'),
  near: t(locale, 'meterNear'),
  onPress: t(locale, 'meterOnPress'),
  framesNote: t(locale, 'meterFramesNote'),
  paused: t(locale, 'meterPaused'),
});
