<template>
  <div
    ref="root"
    class="relative"
    :class="{ 'z-10': nameAt !== null }"
    @keydown.esc="nameAt = null"
  >
    <button
      type="button"
      class="absolute inset-0 w-full flex cursor-pointer"
      :title="label"
      :aria-label="label"
      :aria-expanded="nameAt !== null"
      data-test="life-chapter"
      @click="nameAt = nameAt === null ? $event.offsetY : null"
    >
      <span
        class="w-[3px] bg-current"
        :class="[color, endsBelow || branch ? '' : 'rounded-b-full', { 'mb-4': branch }]"
      ></span>
    </button>
    <!-- Where it ended: hollow, unlike the milestones on the line -->
    <span
      v-if="!startsAbove"
      class="absolute left-[1.5px] top-0 size-2.5 -translate-1/2 rounded-full border-2 border-current bg-[var(--color-background-soft)] pointer-events-none"
      :class="color"
      aria-hidden="true"
      data-test="life-chapter-end"
    ></span>
    <!-- The bend into the row where the chapter begins -->
    <span
      v-if="branch"
      class="absolute left-0 bottom-0 h-4 border-l-[3px] border-b-[3px] border-current rounded-bl-[1rem] pointer-events-none"
      :class="color"
      :style="{ width: branch }"
      aria-hidden="true"
      data-test="life-chapter-start"
    ></span>
    <RouterLink
      v-if="nameAt !== null"
      :to="pageRoute(chapter.id)"
      class="absolute left-full ml-1 -translate-y-1/2 min-h-11 px-3 py-1.5 w-max max-w-56 flex flex-col justify-center rounded-lg border border-gray-200 dark:border-gray-700 bg-[var(--color-background)] shadow-lg text-sm"
      :style="{ top: `${nameAt}px` }"
      data-test="life-chapter-name"
    >
      <span class="break-words text-gray-900 dark:text-gray-100">{{ name }}</span>
      <span class="text-xs text-gray-600 dark:text-gray-400">{{ dates }}</span>
    </RouterLink>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { onClickOutside } from '@vueuse/core'
import type { LifeEvent } from '@/utils/lifeEvents'
import { pageRoute } from '@/utils/pageRoute'

/** The line of a chapter beside the years. A click tells its name, which leads to it. */
const props = defineProps<{
  chapter: LifeEvent
  dates: string
  color?: string
  /** The line goes on beyond its ends */
  startsAbove?: boolean
  endsBelow?: boolean
  /** How far it reaches to the right at its lower end, if it bends there */
  branch?: string
}>()

const { t } = useI18n()
const name = computed(() => props.chapter.title || t('common.untitled'))
const label = computed(() => `${name.value}, ${props.dates}`)

/** Where on the line its name is shown, in pixels from the top */
const nameAt = ref<number | null>(null)
const root = useTemplateRef<HTMLElement>('root')
onClickOutside(root, () => (nameAt.value = null))
</script>
