import { ref, shallowRef, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import type { PhotoFocus } from '@/types'
import { focusObjectPosition, smartObjectPosition } from '@/utils/imageAnalysis'

// Finding the best part takes a moment, and lists show the same pictures again
// and again. Kept in memory only.
const known = new Map<string, Promise<string | undefined>>()

/**
 * Keeps the most interesting part of a cropped picture in view. Bind `style`
 * and `onLoad` to an `<img>` with object-fit: cover. It stays invisible until
 * its position is known, so it doesn't jump.
 *
 * `pictureKey` identifies the picture shown, whatever URL it has. `focus` is
 * the spot that the user chose, if any. With `automatic` off, a picture
 * without one shows its middle.
 */
export function useSmartCrop(
  pictureKey: () => string,
  {
    focus = () => undefined,
    automatic = () => true,
  }: { focus?: () => PhotoFocus | undefined; automatic?: () => boolean } = {},
) {
  const style = ref<{ objectPosition?: string; visibility?: 'hidden' }>({ visibility: 'hidden' })
  const image = shallowRef<HTMLImageElement | null>(null)
  let latest = 0

  async function update(): Promise<void> {
    const img = image.value
    if (!img) return
    const run = ++latest
    const { clientWidth: width, clientHeight: height } = img
    const chosen = focus()
    let position: string | undefined
    if (chosen) {
      position = focusObjectPosition(chosen, img, { width, height })
    } else if (automatic()) {
      // The best part depends on the shape, but not on a few pixels
      const key = `${pictureKey()} ${(width / height).toFixed(1)}`
      let found = known.get(key)
      if (!found) {
        found = smartObjectPosition(img, { width, height })
        // Without a size nothing was looked for
        if (width && height) known.set(key, found)
      }
      position = await found
    }
    // Another picture or shape may have replaced this one meanwhile
    if (run === latest) style.value = position ? { objectPosition: position } : {}
  }

  async function onLoad(event: Event): Promise<void> {
    image.value = event.target as HTMLImageElement
    await update()
  }

  watch(focus, update)
  useResizeObserver(image, () => {
    // While another picture loads, its `load` event brings the position
    if (image.value?.complete) void update()
  })

  return { style, onLoad }
}
