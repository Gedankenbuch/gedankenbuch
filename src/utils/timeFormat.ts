/** How times are shown: as is usual in the app's language, or always one way */
export type TimeFormat = 'auto' | '24h' | '12h'

/**
 * The locale to format times with. The choice travels in the locale itself, so it
 * also works for `timeStyle` and for formats that don't name any parts.
 */
export function timeLocale(locale: string, format: TimeFormat): string {
  if (format === 'auto') return locale
  return `${locale}-u-hc-${format === '24h' ? 'h23' : 'h12'}`
}
