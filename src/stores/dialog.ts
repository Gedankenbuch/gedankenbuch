import { defineStore } from 'pinia'
import { ref } from 'vue'

export type DialogType = 'alert' | 'confirm'

export interface DialogOptions {
  title?: string
  message: string
  confirmText?: string
  cancelText?: string
  type?: DialogType
  /** Show the confirm button in red, for actions that lose data */
  destructive?: boolean
}

export const useDialogStore = defineStore('dialog', () => {
  const isOpen = ref(false)
  const type = ref<DialogType>('alert')
  const title = ref('')
  const message = ref('')
  const confirmText = ref('OK')
  const cancelText = ref('Cancel')
  const destructive = ref(false)
  
  let resolvePromise: (value: boolean) => void = () => {}
  
  function open(options: DialogOptions): Promise<boolean> {
    type.value = options.type || 'alert'
    title.value = options.title || (type.value === 'confirm' ? 'Confirm' : 'Alert')
    message.value = options.message
    confirmText.value = options.confirmText || 'OK'
    cancelText.value = options.cancelText || 'Cancel'
    destructive.value = options.destructive ?? false
    isOpen.value = true
    
    return new Promise((resolve) => {
      resolvePromise = resolve
    })
  }

  function confirm() {
    isOpen.value = false
    resolvePromise(true)
  }

  function cancel() {
    isOpen.value = false
    resolvePromise(false)
  }

  // Helper methods
  function showAlert(msg: string, titleStr?: string): Promise<boolean> {
    return open({
      type: 'alert',
      message: msg,
      title: titleStr
    })
  }

  function showConfirm(msg: string, titleStr?: string): Promise<boolean> {
    return open({
      type: 'confirm',
      message: msg,
      title: titleStr
    })
  }

  return {
    isOpen,
    type,
    title,
    message,
    confirmText,
    cancelText,
    destructive,
    open,
    confirm,
    cancel,
    alert: showAlert,
    confirmDialog: showConfirm
  }
})
