<template>
  <div class="px-4 py-4 flex flex-col gap-6">
    <div
      v-if="canSetUp"
      class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4"
      data-test="life-setup"
    >
      <p class="min-w-0 basis-64 grow text-sm">{{ $t('life.setup.hint') }}</p>
      <button
        type="button"
        class="btn-primary min-h-11"
        data-test="life-setup-open"
        @click="showSetup = true"
      >
        {{ $t('life.setup.open') }}
      </button>
    </div>
    <LifeTimeline />
    <MeSetupModal v-if="showSetup" @close="showSetup = false" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LifeTimeline from '@/components/LifeTimeline.vue'
import MeSetupModal from '@/components/MeSetupModal.vue'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import { overlayStack } from '@/utils/overlayStack'
import { lifeRoute } from '@/utils/pageRoute'

/**
 * The life view until the diary's keeper has a page of their own. It is on
 * that page then, and this one only leads there.
 */
const route = useRoute()
const router = useRouter()
const lockStore = useLockStore()
const pagesStore = usePagesStore()

const showSetup = ref(false)
const canSetUp = computed(
  () =>
    pagesStore.loaded &&
    // An own page may be among those that can't be read here
    !pagesStore.unreadableCount &&
    !(lockStore.encryptionEnabled && !lockStore.keyring) &&
    !route.query.year,
)

watch(
  () => pagesStore.me?._id,
  async (id) => {
    if (!id) return
    showSetup.value = false
    // Closing the form goes back in the history, which must come first
    await new Promise((resolve) => setTimeout(resolve))
    await overlayStack.historySettled()
    if (route.name === 'life') await router.replace(lifeRoute(id, route.query))
  },
  { immediate: true },
)
</script>
