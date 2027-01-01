import { ref } from 'vue'
import { useEventListener, useFullscreen } from '@vueuse/core'

/** Whether focus mode is on: full screen, with nothing around the text that isn't needed for writing */
export const focusMode = ref(false)

/** For the app's root: returns what turns focus mode on and off, and keeps it in step with full screen. */
export function useFocusModeToggle(): () => void {
  const { enter, exit } = useFullscreen(document.documentElement)

  // The browser handles Esc in full screen itself and the page never sees the
  // key, only that full screen has ended
  useEventListener(document, 'fullscreenchange', () => {
    if (!document.fullscreenElement) focusMode.value = false
  })

  return () => {
    focusMode.value = !focusMode.value
    void (focusMode.value ? enter() : exit())
  }
}
