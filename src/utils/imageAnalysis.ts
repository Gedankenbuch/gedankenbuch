import smartcrop from 'smartcrop'
import type { PhotoFocus } from '@/types'

/**
 * Loads an image from a URL and returns the HTMLImageElement.
 */
export function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.src = src
        img.onload = () => resolve(img)
        img.onerror = reject
    })
}

/** object-position is a share of the part that is cut off, not of the picture. */
function share(start: number, cutOff: number): number {
  return cutOff > 0 ? Math.round(Math.min(1, Math.max(0, start / cutOff)) * 100) : 50
}

/** The object-position that brings a spot of an image as close to the middle of a box as it goes. */
export function focusObjectPosition(
  focus: PhotoFocus,
  image: { naturalWidth: number; naturalHeight: number },
  box: { width: number; height: number },
): string | undefined {
  if (!box.width || !box.height || !image.naturalWidth || !image.naturalHeight) return undefined
  const scale = Math.max(box.width / image.naturalWidth, box.height / image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale
  const x = share(focus.x * width - box.width / 2, width - box.width)
  const y = share(focus.y * height - box.height / 2, height - box.height)
  return `${x}% ${y}%`
}

/**
 * The object-position that shows the most interesting part of an image cropped
 * to a box of the given size, or undefined for the middle.
 */
export async function smartObjectPosition(
  image: HTMLImageElement,
  box: { width: number; height: number },
): Promise<string | undefined> {
  if (!box.width || !box.height) return undefined
  try {
    const { naturalWidth, naturalHeight } = image
    // Detail alone often wins over a face: a wide strip of a portrait then shows
    // clothes and cuts off the head. People, and most other subjects, are above
    // the middle, so that area gets a small bonus. Found by trying out weights.
    const boost = [
      {
        x: naturalWidth * 0.2,
        y: naturalHeight * 0.08,
        width: naturalWidth * 0.6,
        height: naturalHeight * 0.47,
        weight: 0.004,
      },
    ]
    const { topCrop } = await smartcrop.crop(image, { ...box, minScale: 1, boost })
    const x = share(topCrop.x, naturalWidth - topCrop.width)
    const y = share(topCrop.y, naturalHeight - topCrop.height)
    return `${x}% ${y}%`
  } catch (err) {
    console.error('SmartCrop analysis failed:', err)
    return undefined
  }
}
