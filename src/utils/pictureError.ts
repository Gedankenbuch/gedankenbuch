/** Whether pica refused to work because the browser alters picture data. */
export function isPictureBlocked(error: unknown): boolean {
  const message = error instanceof Error ? error.message : ''
  return /^Pica: cannot (create canvas|use getImageData)/.test(message)
}

/**
 * The message for a picture that could not be added, as an i18n key.
 *
 * Browsers with fingerprinting protection alter the pixels a page reads. Pica,
 * which shrinks pictures here, notices that and refuses with one of two errors.
 * Trying another picture doesn't help then, so it gets its own explanation.
 */
export function pictureErrorKey(error: unknown): string {
  return isPictureBlocked(error) ? 'picture.blockedByBrowser' : 'picture.failed'
}
