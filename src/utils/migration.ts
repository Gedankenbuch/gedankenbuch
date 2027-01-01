import { ref } from 'vue'

/**
 * Set while all entries are being encrypted or decrypted. Locking drops the
 * keys and so breaks this off, which is why the lock waits for it.
 */
export const migration = ref<{
  kind: 'encrypting' | 'decrypting'
  done: number
  total: number
} | null>(null)
