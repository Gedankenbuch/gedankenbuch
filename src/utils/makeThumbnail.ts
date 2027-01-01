const WIDTH = 120

/**
 * URL of a small copy of a picture. Showing a month of full-size photos in a
 * calendar makes the browser decode all of them. Where it can't be resized this
 * is an object URL of the picture itself, so revoke it when done.
 */
export async function makeThumbnail(image: Blob): Promise<string> {
  try {
    const bitmap = await createImageBitmap(image, { resizeWidth: WIDTH, resizeQuality: 'medium' })
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
    bitmap.close()
    // Not toBlob: it waits for the page to be idle, and this is only a few KB
    return canvas.toDataURL('image/jpeg', 0.8)
  } catch {
    return URL.createObjectURL(image)
  }
}
