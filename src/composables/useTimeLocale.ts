import { computed, type ComputedRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '@/stores/config'
import { timeLocale } from '@/utils/timeFormat'

/** The locale for everything that shows a time of day; plain dates only need `locale`. */
export function useTimeLocale(): ComputedRef<string> {
  const { locale } = useI18n()
  const config = useConfigStore()
  return computed(() => timeLocale(locale.value, config.timeFormat))
}
