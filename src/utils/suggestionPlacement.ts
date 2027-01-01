import { shift, size } from '@floating-ui/dom'

const PADDING = 8
const MAX_HEIGHT = 288
const MIN_HEIGHT = 96

/**
 * Keeps a list that opens while typing fully on screen. With the phone's
 * keyboard open there may be too little room above and below the text, so the
 * list gets as high as fits there and scrolls.
 */
export const suggestionPlacement = {
  middleware: [
    shift({ padding: PADDING }),
    size({
      padding: PADDING,
      apply({ availableHeight, elements }) {
        const height = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.floor(availableHeight)))
        elements.floating.style.maxHeight = `${height}px`
      },
    }),
  ],
}
