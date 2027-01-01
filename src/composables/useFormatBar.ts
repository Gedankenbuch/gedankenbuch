import { useLocalStorage } from '@vueuse/core'

/** Whether the editor shows its formatting buttons: hidden until asked for, then as last left on this device. */
export const showFormatBar = useLocalStorage('memoir_format_bar', false)
