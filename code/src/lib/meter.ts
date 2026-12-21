// The words <site-meter> writes next to its numbers, from content/i18n. Passed as one data attribute, so the
// element (elements/site-meter.js) holds no copy and a translation never needs a code change.
import { t } from './site.ts';

export const meterLabels = (locale: string) => JSON.stringify({
  file: t(locale, 'meterFile'),
  files: t(locale, 'meterFiles'),
  fromCache: t(locale, 'meterFromCache'),
  sizedFromBuild: t(locale, 'meterSizedFromBuild'),
  cache: t(locale, 'meterCache'),
  kind_html: 'HTML',
  kind_js: 'JavaScript',
  kind_css: 'CSS',
  kind_img: t(locale, 'meterKindImg'),
  kind_font: t(locale, 'meterKindFont'),
  kind_other: t(locale, 'meterKindOther'),
  unreported: t(locale, 'meterFilesNotReported'),
  notReported: t(locale, 'meterNotReported'),
  network: t(locale, 'meterNetwork'),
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
