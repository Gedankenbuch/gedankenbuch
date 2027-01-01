import { onScopeDispose, ref, type Ref } from 'vue'

/** The current time in milliseconds, looked up twice a minute: enough for sun and moon. */
export function useSlowClock(): Ref<number> {
  const now = ref(Date.now())
  const timer = window.setInterval(() => (now.value = Date.now()), 30_000)
  onScopeDispose(() => window.clearInterval(timer))
  return now
}
