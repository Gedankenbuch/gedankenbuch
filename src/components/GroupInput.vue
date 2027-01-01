<template>
  <div>
    <label :for="id" class="block text-sm font-medium mb-1">{{ $t('pages.group') }}</label>
    <input
      :id="id"
      v-model="model"
      class="input-field"
      autocomplete="off"
      :placeholder="$t(kind === 'person' ? 'pages.groupPersonExample' : 'pages.groupOtherExample')"
      :aria-describedby="`${id}-hint`"
      data-test="page-group"
    />
    <div v-if="offered.length" class="flex flex-wrap gap-x-4 gap-y-1 mt-1">
      <button
        v-for="name in offered"
        :key="name"
        type="button"
        class="tap-target text-sm text-text-light hover:text-gray-900 dark:hover:text-gray-100"
        data-test="group-option"
        @click="model = name"
      >
        + {{ name }}
      </button>
    </div>
    <p :id="`${id}-hint`" class="mt-1 text-xs text-gray-500 dark:text-gray-400">
      {{ $t('pages.groupHint') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { isSameTag } from '@/utils/tags'

const props = defineProps<{
  kind: string
  /** Groups that other collections of the kind have */
  names: string[]
}>()
const model = defineModel<string>({ required: true })

const id = useId()
const offered = computed(() => props.names.filter((name) => !isSameTag(name, model.value.trim())))
</script>
