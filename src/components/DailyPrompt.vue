<template>
  <div
    class="daily-prompt cursor-pointer transition-all duration-300"
    :class="[
      viewMode === 'cards' 
        ? 'group relative flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800 hover:shadow-xl h-64 mb-8' 
        : 'relative mx-2.5 mb-8'
    ]"
    @click="$emit('create')"
  >
    <!-- CARD LAYOUT CONTENT -->
    <template v-if="viewMode === 'cards'">
        <!-- Background Gradient -->
        <div
        class="absolute inset-0 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-stone-800 dark:to-stone-900 opacity-50"
        ></div>

        <!-- Header Overlay -->
        <div class="absolute top-0 left-0 right-0 p-2 flex justify-between items-start z-10 pointer-events-none">
            
            <!-- Date Badge -->
            <div class="flex items-baseline gap-1 px-2 py-1 rounded-md backdrop-blur-sm bg-white/60 dark:bg-gray-700/60 text-gray-900 dark:text-gray-100">
                <span class="text-xl font-bold leading-none">{{ dayNumber }}</span>
                <span class="text-xs font-semibold uppercase tracking-wide opacity-80">{{ weekDay }}</span>
            </div>
            
            <!-- Time Badge -->
            <div class="px-2 py-1 rounded-full backdrop-blur-sm text-xs font-medium border shadow-sm bg-white/60 dark:bg-gray-700/60 border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300">
                {{ timeString }}
            </div>
        </div>

        <button
          type="button"
          class="tap-target absolute bottom-2 right-2 z-10 p-1 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700"
          :title="$t('dailyPrompt.dismiss')"
          :aria-label="$t('dailyPrompt.dismiss')"
          data-test="daily-prompt-dismiss"
          @click.stop="$emit('dismiss')"
        >
          <XMarkIcon />
        </button>
        
        <div class="relative flex flex-col items-center justify-center flex-1 p-6 text-center space-y-3 z-0">
        <div class="text-5xl transition-transform group-hover:scale-110 duration-300 drop-shadow-sm">
            {{ currentIcon }}
        </div>
        
        <div class="space-y-1 max-w-[80%]">
            <h3 class="font-serif text-xl font-medium text-gray-800 dark:text-gray-200 leading-tight">
            {{ currentPrompt }}
            </h3>
        </div>
        </div>

        <!-- Decorative border -->
        <div class="absolute inset-2 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg pointer-events-none group-hover:border-amber-300 dark:group-hover:border-amber-700 transition-colors duration-300 opacity-50"></div>
        
        <div class="absolute bottom-3 w-full text-center">
            <p class="text-xs uppercase tracking-widest text-gray-500 dark:text-gray-400 font-medium opacity-75 group-hover:opacity-100 transition-opacity">
            {{ $t('dailyPrompt.tapToWrite') }}
            </p>
        </div>
    </template>

    <!-- LIST LAYOUT CONTENT -->
    <template v-else>
         <!-- Day Header (Matches DayContainer) -->
         <div v-if="showDay" class="sticky top-[env(safe-area-inset-top)] z-10 px-0 py-2 mb-2 h-10 text-xl border-b border-neutral-700 font-thin bg-[var(--color-background-mute)] flex items-center gap-2">
          <h4>
            <span>{{ $t('dates.today') }}, {{ weekDay }}, {{ fullDateString }}</span>
          </h4>   
         </div>

         <!-- Prompt Content (Inline Style) -->
         <div class="group relative flex flex-row items-center gap-4 py-4 px-4 rounded-lg bg-amber-50/50 dark:bg-gray-800/30 hover:bg-amber-50 dark:hover:bg-gray-800 border border-dashed border-gray-300 dark:border-gray-700 hover:border-amber-300 dark:hover:border-amber-700 transition-all">
             
             <!-- Icons/Visuals -->
             <div class="text-3xl group-hover:scale-110 transition-transform duration-300 filter drop-shadow-sm">
                 {{ currentIcon }}
             </div>

             <div class="flex-1">
                 <h3 class="font-serif text-lg text-gray-800 dark:text-gray-200 group-hover:text-amber-800 dark:group-hover:text-amber-100 transition-colors leading-snug">
                     {{ currentPrompt }}
                 </h3>
                 <p class="text-xs uppercase tracking-widest text-gray-500 dark:text-gray-400 mt-1 font-medium group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                     {{ $t('dailyPrompt.tapToCreate') }}
                 </p>
             </div>

             <button
               type="button"
               class="tap-target shrink-0 self-start p-1 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700"
               :title="$t('dailyPrompt.dismiss')"
               :aria-label="$t('dailyPrompt.dismiss')"
               data-test="daily-prompt-dismiss"
               @click.stop="$emit('dismiss')"
             >
               <XMarkIcon />
             </button>
         </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { useSlowClock } from '@/composables/useSlowClock'
import { useTimeLocale } from '@/composables/useTimeLocale'
import type { WritingAbout } from '@/utils/writingTime'

const { tm, locale } = useI18n()
const clockLocale = useTimeLocale()

const props = withDefaults(defineProps<{
  viewMode?: 'list' | 'cards'
  /** What the question is about, see utils/writingTime.ts */
  about?: WritingAbout
  /** Off if the day's own heading follows right below */
  showDay?: boolean
}>(), {
  viewMode: 'cards',
  about: 'now',
  showDay: true,
})

defineEmits<{ (e: 'create'): void; (e: 'dismiss'): void }>()

const currentPrompt = ref('')
const currentIcon = ref('')

// Date/Time Logic
const time = useSlowClock()
const now = computed(() => new Date(time.value))
const dayNumber = computed(() => now.value.getDate().toString().padStart(2, '0'))
const weekDay = computed(() => now.value.toLocaleDateString(locale.value, { weekday: 'long' }))
const timeString = computed(() => now.value.toLocaleTimeString(clockLocale.value, { hour: '2-digit', minute: '2-digit' }))
const fullDateString = computed(() => now.value.toLocaleDateString(locale.value, {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
}))

function choosePrompt() {
  const localizedPrompts = tm(`dailyPrompt.prompts.${props.about}`) as Array<{ text: string, icon: string }>
  const randomIndex = Math.floor(Math.random() * localizedPrompts.length)
  const selection = localizedPrompts[randomIndex]
  currentPrompt.value = selection.text
  currentIcon.value = selection.icon
}
watch([() => props.about, () => locale.value], choosePrompt, { immediate: true })
</script>

<style scoped>
@reference "../assets/main.css";
</style>
