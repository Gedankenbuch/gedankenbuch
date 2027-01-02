<template>
  <div
    class="entry-card diary-font group relative flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800 hover:shadow-xl transition-all cursor-pointer h-64"
    :class="{ isolate: selection?.active.value }"
    @click="$emit('click')"
  >
    <!-- Locked State Overlay -->


    <!-- Image Cover (Only if exists AND not locked) -->
    <div v-if="coverImage" class="relative h-32 w-full overflow-hidden shrink-0">
       <img :src="coverImage" :style="coverImageStyle" class="w-full h-full object-cover transition-[filter] duration-300" :class="{ 'blur-xl': isLocked }" loading="lazy" @load="onCoverLoad" />
       
       <!-- Gradient for text readability on image -->
       <div class="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-transparent"></div>

       <!-- Locked Icon Overlay -->
       <div v-if="isLocked" class="absolute inset-0 flex items-center justify-center z-10">
            <LockClosedIcon class="w-10 h-10 text-white/80 drop-shadow-lg" />
       </div>
    </div>
    
    <!-- Header Overlay (Always present, adapted style based on cover) -->
    <div class="absolute top-0 left-0 right-0 p-1 flex z-1 justify-between items-start pointer-events-none">
        
        <!-- Date Badge -->
        <div class="flex items-baseline gap-1 px-2 py-1 rounded-md backdrop-blur-sm" 
             :class="(coverImage) ? 'text-white' : 'bg-gray-100/80 dark:bg-gray-700/80 text-gray-900 dark:text-gray-100'">
            <span class="text-xl font-bold leading-none">{{ dayNumber }}</span>
            <span class="text-xs font-semibold uppercase tracking-wide opacity-80">{{ weekDay }}</span>
        </div>
        
        <!-- Time Badge, which makes room for the tick while selecting. Not for a day without a time. -->
        <div v-if="!selection?.active.value && (timeString || !isSynced)" data-test="card-time" class="px-2 py-1 rounded-full backdrop-blur-sm text-xs font-medium border shadow-sm flex items-center gap-1"
             :class="(coverImage) ? 'bg-black/30 border-white/20 text-white' : 'bg-white/80 dark:bg-gray-700/80 border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300'">
            {{ timeString }}
            <CloudArrowUpIcon v-if="!isSynced" class="w-3 h-3" :title="$t('common.pendingSync')" />
        </div>
    </div>

    <!-- Favorite Star (Overlay). A covered entry has a large lock instead of the small one. -->
    <div
      v-if="flags"
      class="absolute bottom-2 right-2 z-10 flex gap-1 drop-shadow-md pointer-events-none"
    >
      <LockedMark v-if="entry.restricted && !isLocked" class="text-red-600 dark:text-red-400" />
      <FlagIcon v-if="entry.milestone" class="text-blue-700 dark:text-blue-300" />
      <StarIcon v-if="entry.favorite" class="w-5 h-5 text-yellow-400" />
    </div>

    <!-- Content Body -->
    <div class="flex flex-col flex-1 relative bg-white dark:bg-gray-800"
         :class="(coverImage) ? 'p-3' : 'p-3 pt-10'">
         <!-- Add top padding if no image to avoid overlap with headers -->
      
      <h3 v-if="entry.title" class="font-bold text-base text-gray-900 dark:text-gray-100 line-clamp-1 mb-1">
        {{ entry.title }}
      </h3>

      <div v-if="!isLocked" class="text-sm text-gray-600 dark:text-gray-400 overflow-hidden text-ellipsis leading-relaxed"
           :class="audioAttachments.length > 0 ? 'mb-2' : ''"
           :style="textClamp">
        {{ entry.isEncrypted ? $t('entry.encrypted') : plainTextContent }}
      </div>
      
      <!-- Fallback for Locked Text Entry (No Image) -->
      <div v-else-if="isLocked && !coverImage" class="flex-1 flex items-center justify-center text-gray-400" :title="$t('entry.lockedContent')">
          <LockClosedIcon class="w-8 h-8 opacity-50" />
      </div>
      
      <!-- Audio Player Row -->
      <div v-if="audioAttachments.length > 0 && !isLocked" class="mt-auto shrink-0 pt-2 border-t border-gray-100 dark:border-gray-700 flex items-center gap-2">
          <button
              @click.stop="toggleAudio"
              class="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 text-primary dark:text-primary-light flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors flex-shrink-0"
              :title="isPlaying ? $t('common.stopAudio') : $t('common.playAudio')"
          >
              <StopIcon v-if="isPlaying" class="w-4 h-4 text-red-500" />
              <PlayIcon v-else class="w-4 h-4" />
          </button>
          <div class="text-xs text-gray-500 dark:text-gray-400 truncate flex-1">
             {{ audioAttachments.length > 1 ? $t('entry.recordings', { n: audioAttachments.length }) : $t('entry.audioRecording') }}
          </div>
      </div>

      <!-- One line, however many there are: the cards keep their height -->
      <div
        v-if="tags.length"
        class="flex shrink-0 gap-1 text-xs"
        :class="[
          audioAttachments.length > 0 ? 'pt-1.5' : 'mt-auto pt-1',
          ['', 'pr-6', 'pr-12', 'pr-18'][flags],
        ]"
        :title="tags.join(', ')"
        data-test="card-tags"
      >
        <span
          v-for="tag in tags.slice(0, MAX_TAGS)"
          :key="tag"
          class="min-w-0 truncate px-1.5 py-0.5 rounded bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
          data-test="card-tag"
        >
          {{ labelOf(tag) }}
        </span>
        <span v-if="tags.length > MAX_TAGS" class="shrink-0 py-0.5 text-gray-500 dark:text-gray-400">
          +{{ tags.length - MAX_TAGS }}
        </span>
      </div>
    </div>
    <EntryTick :entry="entry" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted, type CSSProperties } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Entry, MediaAttachment } from '../types'
import { FlagIcon, StarIcon } from '@heroicons/vue/24/solid'
import { LockClosedIcon, PlayIcon, StopIcon, CloudArrowUpIcon } from '@heroicons/vue/24/outline'
import { useTagLabel } from '@/composables/useTagLabel'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import LockedMark from './LockedMark.vue'
import { useSmartCrop } from '@/composables/useSmartCrop'
import { entryPhotos } from '@/utils/entryPhotos'
import { asAudioBlob, isAudioAttachment } from '@/utils/audioAttachment'
import { toBlob } from '@/utils/toBlob'
import { htmlToSearchText } from '@/utils/textSearch'

import { useEntrySelection } from '@/composables/useEntrySelection'
import EntryTick from './EntryTick.vue'

import { entryDate } from '@/utils/entryTime'
const props = defineProps<{
  entry: Entry
}>()

const selection = useEntrySelection()

defineEmits<{
  (e: 'click'): void
}>()

const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const { locale } = useI18n()
const clockLocale = useTimeLocale()
const coverImage = ref<string | null>(null)

const isLocked = computed(() => {
    return props.entry.restricted && !lockStore.entriesUnlocked
})

const MAX_TAGS = 2
const { labelOf } = useTagLabel()
const pagesStore = usePagesStore()
// An entry that can't be decrypted has only the stored tokens of its tags
const tags = computed(() =>
  isLocked.value || props.entry.isEncrypted
    ? []
    : (props.entry.tags ?? []).filter((tag) => !pagesStore.isTagHidden(tag)),
)

/** Icons in the corner, which the tags leave room for */
const flags = computed(
  () =>
    [
      props.entry.favorite,
      props.entry.milestone,
      props.entry.restricted && !isLocked.value,
    ].filter(Boolean).length,
)

/** As many lines of text as fit above the recording and the tags. */
const textClamp = computed<CSSProperties>(() => {
    let lines = coverImage.value ? 3 : 6
    if (audioAttachments.value.length) lines -= coverImage.value ? 2 : 1
    if (tags.value.length) lines -= 1
    return lines > 0
        ? { display: '-webkit-box', '-webkit-box-orient': 'vertical', '-webkit-line-clamp': lines }
        : { display: 'none' }
})

const dayNumber = computed(() => {
    return entryDate(props.entry).getDate().toString().padStart(2, '0')
})

const weekDay = computed(() => {
    return entryDate(props.entry).toLocaleDateString(locale.value, { weekday: 'short' })
})

const timeString = computed(() => {
    if (props.entry.timeUnknown) return ''
    return entryDate(props.entry).toLocaleTimeString(clockLocale.value, { hour: '2-digit', minute: '2-digit' })
})

const isSynced = computed(() => {
    return entriesStore.isEntrySynced(props.entry._id)
})

const plainTextContent = computed(() => {
    return htmlToSearchText(props.entry.content)
})

// Image Loading Logic
const coverName = computed(() => entryPhotos(props.entry)[0]?.name)
const { style: coverImageStyle, onLoad: onCoverLoad } = useSmartCrop(
  () => `${props.entry._id}/${coverName.value}`,
  { focus: () => props.entry.photoView?.focus?.[coverName.value ?? ''] },
)

const audioAttachments = computed(() => {
    if (!props.entry._attachments) return []
    return (Object.entries(props.entry._attachments) as [string, MediaAttachment][])
        .filter(([filename, meta]) => isAudioAttachment(filename, meta.content_type))
        .map(([filename]) => filename)
})

const audioHelpers = ref<{ audio: HTMLAudioElement; filename: string } | null>(null)
const isPlaying = ref(false)

async function toggleAudio() {
    if (!audioAttachments.value.length) return
    const filename = audioAttachments.value[0]

    // Stop if already playing
    if (audioHelpers.value && isPlaying.value) {
        audioHelpers.value.audio.pause()
        audioHelpers.value = null
        isPlaying.value = false
        return
    }
    
    // Stop any existing (just in case)
    if (audioHelpers.value) {
        audioHelpers.value.audio.pause()
        audioHelpers.value = null
    }

    try {
        const blob = await entriesStore.getEntryImage(props.entry._id, filename)
        if (!blob) return

        const type = props.entry._attachments?.[filename]?.content_type
        const url = URL.createObjectURL(asAudioBlob(toBlob(blob), filename, type))
        const audio = new Audio(url)
        
        audio.onended = () => {
            isPlaying.value = false
            audioHelpers.value = null
        }
        
        audioHelpers.value = { audio, filename }
        isPlaying.value = true
        await audio.play()
    } catch (e) {
        console.error('Failed to play audio', e)
        isPlaying.value = false
        audioHelpers.value = null
    }
}

watch([() => props.entry._attachments, coverName], () => {
    loadCoverImage()
}, { deep: true })

onMounted(() => {
    loadCoverImage()
})

async function loadCoverImage() {
    const filename = coverName.value
    if (!filename) {
        coverImage.value = null
        return
    }
    const blob = await entriesStore.getEntryImage(props.entry._id, filename)
    // Another picture may have become the main one meanwhile
    if (blob && filename === coverName.value) coverImage.value = URL.createObjectURL(blob as Blob)
}
</script>

<style scoped>

</style>
