const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'] as const

export function isImageAttachment(filename: string, contentType?: string | null): boolean {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  const isExtImage = imageExtensions.includes(ext as typeof imageExtensions[number])
  const isTypeImage = contentType?.startsWith('image/') ?? false
  return isTypeImage || isExtImage
}

export { imageExtensions }
