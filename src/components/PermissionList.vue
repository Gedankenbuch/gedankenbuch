<template>
  <section class="space-y-2" data-test="permissions">
    <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('permissions.description') }}</p>
    <ul class="divide-y divide-gray-100 dark:divide-gray-800">
      <li
        v-for="{ id, answer } in shown"
        :key="id"
        class="flex flex-wrap items-start gap-x-3 gap-y-2 py-3"
        :data-test="`permission-${id}`"
        :data-answer="answer"
      >
        <div class="flex-1 min-w-48">
          <p class="text-base font-medium text-gray-900 dark:text-gray-100">
            {{ $t(`permissions.${id}.title`) }}
            <span class="ml-1 text-sm font-normal" :class="COLORS[answer]">{{
              $t(`permissions.answers.${answer}`)
            }}</span>
          </p>
          <p class="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
            {{ $t(`permissions.${id}.detail`) }}
          </p>
          <p v-if="answer === 'denied'" class="text-sm text-amber-700 dark:text-amber-400 mt-1">
            {{ $t('permissions.howToAllow') }}
          </p>
          <p
            v-if="failed === id"
            class="text-sm text-amber-700 dark:text-amber-400 mt-1"
            role="status"
          >
            {{ $t(id === 'storage' ? 'safety.persistRefused' : 'permissions.failed') }}
          </p>
        </div>
        <button
          v-if="canAskFor(id) && ['prompt', 'notYet', 'unknown'].includes(answer)"
          type="button"
          class="btn-secondary shrink-0"
          :disabled="asking"
          @click="ask(id)"
        >
          {{ $t('permissions.allow') }}
        </button>
        <button
          v-else-if="id === 'notifications' && answer === 'granted'"
          type="button"
          class="btn-secondary shrink-0"
          @click="test"
        >
          {{ $t('permissions.test') }}
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import {
  askForPermission,
  canAskFor,
  getPermission,
  PERMISSIONS,
  showTestNotification,
  type Permission,
  type PermissionAnswer,
} from '@/utils/permissions'

const COLORS: Record<PermissionAnswer, string> = {
  granted: 'text-green-700 dark:text-green-400',
  denied: 'text-amber-700 dark:text-amber-400',
  prompt: 'text-gray-500 dark:text-gray-400',
  notYet: 'text-gray-500 dark:text-gray-400',
  unknown: 'text-gray-500 dark:text-gray-400',
  unsupported: 'text-gray-500 dark:text-gray-400',
}

const { t } = useI18n()
const answers = ref<Partial<Record<Permission, PermissionAnswer>>>({})
const asking = ref(false)
const failed = ref<Permission | null>(null)

const shown = computed(() =>
  PERMISSIONS.flatMap((id) => {
    const answer = answers.value[id]
    // Most browsers don't restrict the local network, so there is nothing to say
    if (!answer || (id === 'localNetwork' && answer === 'unsupported')) return []
    return [{ id, answer }]
  }),
)

async function refresh() {
  const found = await Promise.all(PERMISSIONS.map(getPermission))
  PERMISSIONS.forEach((id, i) => {
    // An answer given here is better than none
    if (found[i] !== 'unknown' || !answers.value[id]) answers.value[id] = found[i]
  })
}

async function ask(id: Permission) {
  asking.value = true
  failed.value = null
  try {
    const answer = await askForPermission(id)
    answers.value[id] = answer
    if (answer === 'notYet') failed.value = id
  } catch (error) {
    console.warn(`Asking for ${id} failed`, error)
    failed.value = id
  } finally {
    asking.value = false
  }
}

async function test() {
  failed.value = null
  try {
    await showTestNotification(t('permissions.testTitle'), t('permissions.testBody'))
  } catch (error) {
    console.warn('Test notification failed', error)
    failed.value = 'notifications'
  }
}

onMounted(refresh)
// Back from the settings of the browser or phone
useEventListener(window, 'focus', refresh)
</script>
