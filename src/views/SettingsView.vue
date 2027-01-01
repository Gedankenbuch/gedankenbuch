<template>
  <div class="relative max-w-xl mx-auto p-4 pb-24 min-h-[60vh]">
    <button
      @click="router.push({ name: 'timeline' })"
      class="absolute top-4 right-4 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors focus:outline-none"
      :aria-label="$t('common.close')"
    >
      <XMarkIcon class="w-6 h-6" />
    </button>

    <header class="mb-8 pt-2">
      <h1
        class="text-3xl font-bold mb-8 font-serif tracking-tight text-gray-900 dark:text-gray-100"
      >
        {{ $t('settings.title') }}
      </h1>

      <nav
        ref="tabBar"
        class="relative flex items-center gap-6 overflow-x-auto pb-1 border-b border-gray-200 dark:border-gray-800 no-scrollbar"
      >
        <button
          v-for="tab in tabsWithLabels"
          :key="tab.id"
          :aria-current="activeTab === tab.id ? 'page' : undefined"
          @click="activeTab = tab.id"
          class="relative pb-3 text-sm font-medium tracking-wide uppercase transition-all duration-200 whitespace-nowrap border-b-2"
          :class="[
            activeTab === tab.id
              ? 'border-gray-900 text-gray-900 dark:border-gray-100 dark:text-gray-100'
              : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300',
          ]"
        >
          {{ tab.label }}
          <UpdateDot v-if="tab.id === 'system'" class="top-0 -right-3" />
        </button>
      </nav>
    </header>

    <div class="mt-6">
      <!-- General Section -->
      <transition
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="opacity-0 translate-y-2"
        enter-to-class="opacity-100 translate-y-0"
        mode="out-in"
      >
        <div v-if="activeTab === 'general'" key="general" class="space-y-8">
          <div class="space-y-3">
            <label class="block text-sm font-medium text-gray-900 dark:text-gray-100">{{
              $t('settings.general.diaryName') || 'Diary Name'
            }}</label>
            <input
              type="text"
              v-model="db.name"
              class="input-field opacity-60 cursor-not-allowed"
              placeholder="Gedankenbuch"
              disabled
              :title="$t('settings.general.diaryName')"
            />
          </div>

          <div class="space-y-2 pt-2">
            <label
              for="language-select"
              class="text-base font-medium text-gray-900 dark:text-gray-100 cursor-pointer"
              >{{ $t('settings.general.language') }}</label
            >
            <p class="text-sm text-gray-500 dark:text-gray-400 mb-2">
              {{ $t('settings.general.languageDescription') || 'Choose your preferred language' }}
            </p>
            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="l in availableLanguages"
                :key="l.id"
                @click="selectedLanguage = l.id"
                class="px-3 py-2 text-sm rounded-lg border transition-all duration-200"
                :class="[
                  selectedLanguage === l.id
                    ? 'bg-gray-900 text-white border-gray-900 dark:bg-gray-100 dark:text-gray-900 dark:border-gray-100 scale-[1.02]'
                    : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700 dark:hover:border-gray-600',
                ]"
              >
                {{ l.label }}
              </button>
            </div>
          </div>

          <div class="space-y-2 pt-2" role="group" aria-labelledby="time-format-label">
            <p id="time-format-label" class="text-base font-medium text-gray-900 dark:text-gray-100">
              {{ $t('settings.general.timeFormat') }}
            </p>
            <p class="text-sm text-gray-500 dark:text-gray-400 mb-2">
              {{ $t('settings.general.timeFormatDescription') }}
            </p>
            <div class="grid grid-cols-3 gap-2">
              <button
                v-for="f in timeFormats"
                :key="f"
                type="button"
                :data-test="`time-format-${f}`"
                :aria-pressed="config.timeFormat === f"
                @click="config.saveTimeFormat(f)"
                class="px-3 py-2 text-sm rounded-lg border transition-all duration-200"
                :class="[
                  config.timeFormat === f
                    ? 'bg-gray-900 text-white border-gray-900 dark:bg-gray-100 dark:text-gray-900 dark:border-gray-100 scale-[1.02]'
                    : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700 dark:hover:border-gray-600',
                ]"
              >
                {{ $t(`settings.general.timeFormats.${f}`) }}
              </button>
            </div>
          </div>

          <div class="space-y-2 pt-2">
            <label
              for="home-time-zone"
              class="block text-base font-medium text-gray-900 dark:text-gray-100"
            >
              {{ $t('settings.general.homeTimeZone') }}
            </label>
            <p class="text-sm text-gray-500 dark:text-gray-400 mb-2">
              {{ $t('settings.general.homeTimeZoneDescription') }}
            </p>
            <select
              id="home-time-zone"
              v-model="selectedTimeZone"
              class="input-field"
              data-test="home-time-zone"
            >
              <option v-for="zone in timeZones" :key="zone" :value="zone">
                {{ zone.replace(/_/g, ' ') }}
              </option>
            </select>
          </div>

          <LockScreenSettings />

          <div class="space-y-6">
            <div class="flex items-center justify-between group">
              <div>
                <label
                  for="dark-mode"
                  class="text-base font-medium text-gray-900 dark:text-gray-100 cursor-pointer"
                  >{{ $t('settings.general.darkMode') || 'Dark Mode' }}</label
                >
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                  {{
                    $t('settings.general.darkModeDescription') ||
                    'Switch between light and dark themes'
                  }}
                </p>
              </div>
              <input id="dark-mode" type="checkbox" v-model="isDark" class="toggle-checkbox" />
            </div>

            <div class="flex items-center justify-between group">
              <div>
                <label
                  for="typewriter-mode"
                  class="text-base font-medium text-gray-900 dark:text-gray-100 cursor-pointer"
                  >{{ $t('settings.general.typewriterMode') }}</label
                >
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                  {{ $t('settings.general.typewriterModeDescription') }}
                </p>
              </div>
              <input
                id="typewriter-mode"
                type="checkbox"
                v-model="typewriter"
                class="toggle-checkbox"
              />
            </div>

            <div class="flex items-center justify-between group">
              <div>
                <label
                  for="timeline-view"
                  class="text-base font-medium text-gray-900 dark:text-gray-100 cursor-pointer"
                  >{{ $t('common.view') }}</label
                >
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                  {{
                    $t('settings.general.cardViewDescription') ||
                    'Display entries as cards in a grid'
                  }}
                </p>
              </div>
              <input
                id="timeline-view"
                type="checkbox"
                v-model="isCardView"
                class="toggle-checkbox"
              />
            </div>

            <div class="space-y-2 pt-2">
              <label
                for="font-family"
                class="text-base font-medium text-gray-900 dark:text-gray-100 cursor-pointer"
                >{{ $t('settings.general.font') }}</label
              >
              <p class="text-sm text-gray-500 dark:text-gray-400 mb-2">
                {{
                  $t('settings.general.fontDescription') || 'Choose the font for your diary entries'
                }}
              </p>
              <div class="grid grid-cols-3 gap-2">
                <button
                  v-for="f in availableFonts"
                  :key="f.id"
                  @click="selectedFont = f.id"
                  class="px-3 py-2 text-sm rounded-lg border transition-all duration-200"
                  :class="[
                    selectedFont === f.id
                      ? 'bg-gray-900 text-white border-gray-900 dark:bg-gray-100 dark:text-gray-900 dark:border-gray-100 scale-[1.02]'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700 dark:hover:border-gray-600',
                  ]"
                  :style="{ fontFamily: `var(--font-${f.id})` }"
                >
                  {{ f.label }}
                </button>
              </div>
            </div>

            <div class="flex items-center justify-between group">
              <div>
                <label
                  for="unlock-entries"
                  class="text-base font-medium text-gray-900 dark:text-gray-100 cursor-pointer"
                  >{{ $t('settings.general.revealHidden') || 'Reveal Hidden Entries' }}</label
                >
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                  {{
                    $t('settings.general.revealHiddenDescription') ||
                    'Temporarily show restricted entries'
                  }}
                </p>
              </div>
              <input
                id="unlock-entries"
                type="checkbox"
                :checked="lock.entriesUnlocked"
                class="toggle-checkbox"
                data-test="reveal-locked"
                @change="toggleLocked"
              />
            </div>
          </div>

          <!-- Shortcuts need a keyboard, so not on phones -->
          <div class="hidden md:flex items-center justify-between gap-4">
            <div>
              <p class="text-base font-medium text-gray-900 dark:text-gray-100">
                {{ $t('shortcuts.title') }}
              </p>
              <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                {{ $t('shortcuts.settingsHint') }}
              </p>
            </div>
            <button
              type="button"
              class="btn-secondary shrink-0"
              data-test="show-shortcuts"
              @click="shortcutsOpen = true"
            >
              {{ $t('shortcuts.showAll') }}
            </button>
          </div>

          <WritingReminderSettings />

          <MapSettings />

          <SavedPlacesSettings />
        </div>

        <!-- Safety Section -->
        <SafetyCheck v-else-if="activeTab === 'safety'" key="safety" @open-tab="openTab" />

        <!-- Sync Section -->
        <div v-else-if="activeTab === 'sync'" key="sync" class="space-y-8">
          <div
            class="p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800 space-y-2"
          >
            <div class="flex items-center justify-between">
              <span class="text-sm font-medium text-gray-700 dark:text-gray-300">{{
                $t('settings.sync.status')
              }}</span>
              <div class="flex flex-col items-end">
                <span
                  class="text-sm font-bold"
                  :class="
                    config.syncStatus === 'offline'
                      ? 'text-amber-600 dark:text-amber-500'
                      : config.syncEnabled
                        ? 'text-green-600 dark:text-green-400'
                        : 'text-gray-500'
                  "
                >
                  {{ config.syncStatus }}
                </span>
                <!-- Sync Verification Info -->
                <div
                  v-if="config.syncEnabled && remoteInfo && localInfo"
                  class="text-xs mt-1 text-right"
                >
                  <span
                    v-if="localDocCount === remoteDocCount"
                    class="text-green-600 dark:text-green-400 font-medium"
                  >
                    {{ $t('settings.sync.everythingIsFine', { n: localDocCount }) }}
                  </span>
                  <span v-else class="text-amber-600 dark:text-amber-500">
                    {{
                      $t('settings.sync.syncing', {
                        local: localDocCount,
                        remote: remoteDocCount,
                      })
                    }}
                  </span>
                </div>
              </div>
            </div>
            <div v-if="config.syncEnabled && remoteInfo" class="mt-3 space-y-2">
              <button
                type="button"
                class="btn-secondary !py-1 !px-2 !text-xs"
                :disabled="checkingSync"
                @click="checkSync"
              >
                {{ checkingSync ? $t('common.processing') : $t('settings.sync.check') }}
              </button>
              <p
                v-if="syncCheckMessage"
                class="text-xs"
                :class="
                  syncCheckOk
                    ? 'text-green-600 dark:text-green-400'
                    : 'text-amber-600 dark:text-amber-500'
                "
              >
                {{ syncCheckMessage }}
              </p>
            </div>
            <div v-if="config.syncError" class="text-sm mt-2">
              <p class="text-red-500" role="alert">{{ config.syncError }}</p>
              <RouterLink
                :to="docSection('sync', locale)"
                class="inline-flex items-center min-h-11 underline underline-offset-4 text-gray-600 dark:text-gray-400"
                data-test="sync-help"
                >{{ $t('help.sync') }}</RouterLink
              >
            </div>
          </div>

          <DocsLink page="sync" />

          <!-- Hand the settings below from a syncing device to a new one -->
          <div class="flex items-center justify-between gap-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">
              {{
                $t(config.syncEnabled ? 'settings.sync.qr.showHint' : 'settings.sync.qr.scanHint')
              }}
            </p>
            <button
              v-if="config.syncEnabled"
              type="button"
              class="btn-secondary shrink-0"
              data-test="show-sync-code"
              :disabled="!lock.hasPin || !remoteUrl || !remoteUsername || !remotePassword"
              @click="syncCodeOpen = true"
            >
              <QrCodeIcon class="w-4 h-4 mr-2" />
              {{ $t('settings.sync.qr.show') }}
            </button>
            <button
              v-else
              type="button"
              class="btn-secondary shrink-0"
              data-test="scan-sync-code"
              :disabled="!lock.hasPin"
              @click="((scanned = false), (syncScanOpen = true))"
            >
              <QrCodeIcon class="w-4 h-4 mr-2" />
              {{ $t('settings.sync.qr.scan') }}
            </button>
          </div>
          <SyncCodeModal v-if="syncCodeOpen" @close="syncCodeOpen = false" />
          <SyncScanModal
            v-if="syncScanOpen"
            @close="syncScanOpen = false"
            @scanned="handleSyncScanned"
          />

          <div class="space-y-4">
            <div class="space-y-2">
              <label class="block text-sm font-medium text-gray-900 dark:text-gray-100">{{
                $t('settings.sync.remoteUrl')
              }}</label>
              <input
                type="text"
                v-model="remoteUrl"
                class="input-field"
                :disabled="config.syncEnabled"
                placeholder="https://example.com/mydb"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="space-y-2">
                <label class="block text-sm font-medium text-gray-900 dark:text-gray-100">{{
                  $t('settings.sync.username')
                }}</label>
                <input
                  type="text"
                  v-model="remoteUsername"
                  class="input-field"
                  :disabled="!lock.hasPin || config.syncEnabled"
                  :placeholder="$t('settings.sync.username')"
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-bwignore
                  data-1p-ignore
                  data-lpignore="true"
                  data-form-type="other"
                />
              </div>
              <div class="space-y-2">
                <label class="block text-sm font-medium text-gray-900 dark:text-gray-100">{{
                  $t('settings.sync.password')
                }}</label>
                <input
                  type="text"
                  v-model="remotePassword"
                  class="input-field masked-input"
                  :disabled="!lock.hasPin || config.syncEnabled"
                  :placeholder="$t('settings.sync.password')"
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-bwignore
                  data-1p-ignore
                  data-lpignore="true"
                  data-form-type="other"
                />
              </div>
            </div>

            <p
              v-if="!lock.hasPin"
              class="text-sm text-amber-600 dark:text-amber-500 flex items-center gap-1"
            >
              <span>⚠️</span> {{ $t('settings.sync.credentialsRequired') }}
            </p>
            <p v-else-if="config.syncEnabled" class="text-sm text-gray-500 dark:text-gray-400">
              {{ $t('settings.sync.disableToEdit') }}
            </p>
          </div>

          <p
            v-if="scanned && !config.syncEnabled"
            role="status"
            class="text-sm text-green-700 dark:text-green-400"
            data-test="sync-scan-result"
          >
            {{ $t('settings.sync.qr.scanned') }}
          </p>

          <div v-if="config.syncNeeds" class="space-y-3" data-test="sync-setup">
            <ProgressBar
              v-if="config.syncNeeds === 'encrypting'"
              :label="$t('e2e.encrypting')"
              :done="config.syncEncrypting?.done ?? 0"
              :total="config.syncEncrypting?.total ?? 0"
            />
            <EncryptionSetup
              v-else-if="config.syncNeeds === 'encryption'"
              :info="$t('settings.sync.needs.encryption')"
              @done="config.enableSync()"
              @cancel="config.syncNeeds = null"
            />
            <BaseModal
              v-else
              :title="$t('e2e.lockedTitle')"
              max-width="max-w-md"
              @close="config.syncNeeds = null"
            >
              <EncryptionUnlockForm
                class="p-5"
                data-test="sync-passphrase"
                :info="$t('settings.sync.needs.passphrase')"
                @unlocked="config.enableSync()"
              />
            </BaseModal>
          </div>

          <div class="flex flex-wrap gap-3 pt-2">
            <button
              class="btn-primary"
              @click="config.testSync()"
              :disabled="!lock.hasPin || !remoteUrl || !remoteUsername || !remotePassword"
            >
              {{ $t('settings.sync.test') }}
            </button>
            <button
              v-if="!config.syncEnabled"
              class="btn-secondary text-green-700 bg-green-50 hover:bg-green-100 dark:bg-green-900/20 dark:text-green-400 dark:hover:bg-green-900/30 border-green-200 dark:border-green-900"
              data-test="enable-sync"
              @click="config.enableSync()"
              :disabled="!!config.syncNeeds || !lock.hasPin || !remoteUrl || !remoteUsername || !remotePassword"
            >
              {{ $t('settings.sync.enable') }}
            </button>
            <button v-else class="btn-secondary" @click="config.disableSync()">
              {{ $t('settings.sync.disable') }}
            </button>
          </div>

          <SyncDevices />
          <ImmichSettings class="pt-6 border-t border-gray-100 dark:border-gray-800" />
        </div>

        <!-- Security Section -->
        <div v-else-if="activeTab === 'security'" key="security" class="space-y-8">
          <div class="space-y-4">
            <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">
              {{ $t('settings.security.lock') }}
            </h3>

            <div
              v-if="lock.hasPin"
              class="p-4 rounded-lg bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/30"
            >
              <div class="flex items-center justify-between">
                <span class="text-green-800 dark:text-green-300 text-sm font-medium">{{
                  $t('settings.security.pinActive')
                }}</span>
                <button
                  @click="handleRemovePin()"
                  data-test="remove-pin"
                  class="btn-secondary !py-1 !px-2 !text-xs text-red-600 hover:text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-900/20"
                >
                  {{ $t('settings.security.removePin') }}
                </button>
              </div>
            </div>

            <div
              v-else
              class="space-y-3 bg-gray-50 dark:bg-gray-800/50 p-4 rounded-lg border border-gray-100 dark:border-gray-800"
            >
              <p class="text-sm text-gray-500 dark:text-gray-400 mb-2">
                {{ $t('settings.security.pinPrompt') }}
              </p>
              <div class="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  v-model="pin"
                  :placeholder="$t('settings.security.newPin')"
                  class="input-field masked-input"
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-bwignore
                  data-1p-ignore
                  data-lpignore="true"
                  data-form-type="other"
                />
                <input
                  type="text"
                  v-model="confirmPin"
                  :placeholder="$t('settings.security.confirmPin')"
                  class="input-field masked-input"
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-bwignore
                  data-1p-ignore
                  data-lpignore="true"
                  data-form-type="other"
                />
              </div>
              <button
                @click="savePin()"
                class="w-full btn-primary justify-center mt-2"
                :disabled="!pin || pin !== confirmPin"
              >
                {{ $t('settings.security.setPin') }}
              </button>
            </div>

            <div v-if="lock.hasPin" class="space-y-2 pt-4">
              <label class="block text-sm font-medium text-gray-900 dark:text-gray-100">{{
                $t('settings.security.autoLock')
              }}</label>
              <select v-model.number="timeout" class="input-field appearance-none cursor-pointer">
                <option :value="2">{{ $t('settings.security.timeout.minutes', { n: 2 }) }}</option>
                <option :value="5">{{ $t('settings.security.timeout.minutes', { n: 5 }) }}</option>
                <option :value="10">
                  {{ $t('settings.security.timeout.minutes', { n: 10 }) }}
                </option>
                <option :value="20">
                  {{ $t('settings.security.timeout.minutes', { n: 20 }) }}
                </option>
                <option :value="0">{{ $t('settings.security.timeout.never') }}</option>
              </select>
            </div>

            <div
              v-if="lock.isBiometricSupported && lock.hasPin"
              class="pt-6 border-t border-gray-100 dark:border-gray-800 space-y-4"
            >
              <div class="flex items-center justify-between">
                <div>
                  <h3 class="text-sm font-medium text-gray-900 dark:text-gray-100">
                    {{ $t('settings.security.passkey') }}
                  </h3>
                  <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    {{ $t('settings.security.passkeyDescription') }}
                  </p>
                </div>
                <div class="flex items-center gap-2">
                  <span
                    v-if="lock.biometricCredentialId"
                    class="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                  >
                    Active
                  </span>
                  <button
                    v-if="!lock.biometricCredentialId"
                    @click="showPasskeySetup = true"
                    class="btn-secondary !py-1 !px-2 !text-xs"
                  >
                    Enable
                  </button>
                  <button
                    v-else
                    @click="handleDisablePasskey()"
                    class="btn-secondary !py-1 !px-2 !text-xs text-red-600 hover:text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-900/20"
                  >
                    Disable
                  </button>
                </div>
              </div>

              <!-- Passkey Setup Modal-like inline -->
              <div
                v-if="showPasskeySetup"
                class="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200"
              >
                <p class="text-xs text-gray-600 dark:text-gray-400 font-medium">
                  {{ $t('settings.security.confirmPinPrompt') }}
                </p>
                <input
                  type="text"
                  v-model="setupPasskeyPin"
                  :placeholder="$t('settings.security.enterCurrentPin')"
                  class="input-field masked-input"
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck="false"
                  data-bwignore
                  data-1p-ignore
                  data-lpignore="true"
                  data-form-type="other"
                />
                <div class="flex gap-2">
                  <button
                    @click="handleEnablePasskey()"
                    class="btn-primary !py-1 !px-3 !text-xs"
                    :disabled="!setupPasskeyPin"
                  >
                    {{ $t('settings.security.confirmRegister') }}
                  </button>
                  <button
                    @click="((showPasskeySetup = false), (setupPasskeyPin = ''))"
                    class="btn-secondary !py-1 !px-3 !text-xs"
                  >
                    {{ $t('common.cancel') }}
                  </button>
                </div>
              </div>
            </div>
            <div
              v-else-if="!lock.isBiometricSupported && lock.hasPin"
              class="pt-6 border-t border-gray-100 dark:border-gray-800"
            >
              <p class="text-xs text-center text-gray-400 italic">
                {{ $t('settings.security.notSupported') }}
              </p>
            </div>
            <!-- Encryption Section -->
            <EncryptionSettings class="pt-6 border-t border-gray-100 dark:border-gray-800" />
          </div>
        </div>

        <BackupSettings v-else-if="activeTab === 'backup'" key="backup" />

        <!-- Data Section -->
        <div v-else-if="activeTab === 'data'" key="data" class="space-y-8">
          <BookExportSettings />
          <ImportSettings />
          <!-- Danger Zone (Moved Up) -->
          <div
            class="p-4 border border-red-100 dark:border-red-900/30 bg-red-50/50 dark:bg-red-900/10 rounded-lg"
          >
            <h3 class="text-lg font-medium text-red-600 dark:text-red-400 mb-2">
              {{ $t('settings.data.reset') }}
            </h3>
            <p class="text-sm text-gray-700 dark:text-gray-300 mb-3 font-medium">
              {{ $t('settings.data.resetDesc1') }}
            </p>
            <p class="text-sm text-gray-600 dark:text-gray-400 mb-4 leading-relaxed">
              {{ $t('settings.data.resetDesc2') }}
            </p>
            <button
              @click="resetDiary()"
              class="btn-secondary text-red-600 dark:text-red-400 border-red-200 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-900/20 w-full sm:w-auto justify-center bg-white dark:bg-transparent"
            >
              <TrashIcon class="w-4 h-4 mr-2" />
              {{ $t('settings.data.reset') }}
            </button>
          </div>

          <!-- Usage Stats (Moved down) -->
          <div class="grid grid-cols-2 gap-4 pt-4 border-t border-gray-100 dark:border-gray-800">
            <div
              class="p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800"
            >
              <p class="text-xs text-gray-500 uppercase tracking-wider mb-1">
                {{ $t('settings.data.storageUsed') }}
              </p>
              <p class="text-xl font-mono font-medium text-gray-900 dark:text-gray-100">
                {{ quota?.usage ? humanFileSize(quota.usage) : 'N/A' }}
              </p>
            </div>
            <div
              class="p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800"
            >
              <p class="text-xs text-gray-500 uppercase tracking-wider mb-1">
                {{ $t('settings.data.quota') }}
              </p>
              <p class="text-xl font-mono font-medium text-gray-900 dark:text-gray-100">
                {{ quota?.quota ? humanFileSize(quota.quota) : 'N/A' }}
              </p>
            </div>
          </div>
        </div>

        <!-- System Section -->
        <div v-else-if="activeTab === 'system'" key="system" class="space-y-8">
          <div class="space-y-4">
            <div>
              <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">
                {{ $t('settings.system.updates') }}
              </h3>
              <p class="text-sm text-gray-500 mb-3">
                {{ $t('settings.system.currentVersion') }}:
                <span class="font-mono text-gray-700 dark:text-gray-300">{{ version }}</span>
              </p>
              <UpdateNotice class="mb-3 max-w-md" />
              <p v-if="!newVersion && selfHosted && !newestVersion" class="text-sm text-gray-500 mb-3">
                {{ $t('settings.system.noReleaseCheck') }}
              </p>

              <div class="flex flex-wrap gap-2">
                <button
                  class="btn-secondary"
                  :class="{ '!bg-green-50 !text-green-700 !border-green-200': showUpToDate }"
                  @click="handleCheckForUpdates"
                  :disabled="isChecking || showUpToDate"
                >
                  <ArrowPathIcon v-if="isChecking" class="w-4 h-4 animate-spin mr-2" />
                  <CheckCircleIcon v-else-if="showUpToDate" class="w-4 h-4 mr-2" />
                  <span v-if="isChecking">{{ $t('common.loading') }}</span>
                  <span v-else-if="showUpToDate">{{ $t('settings.system.upToDate') }}</span>
                  <span v-else>{{ $t('settings.system.checkForUpdates') }}</span>
                </button>

              </div>
            </div>

            <ChangelogList class="pt-6 border-t border-gray-100 dark:border-gray-800" />

            <LegalLinks class="text-sm text-gray-600 dark:text-gray-400" />

            <div
              class="pt-6 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-4"
            >
              <div>
                <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">
                  {{ $t('credits.title') }}
                </h3>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                  {{ $t('credits.settingsHint') }}
                </p>
              </div>
              <RouterLink
                to="/docs/credits"
                class="btn-secondary shrink-0"
                data-test="show-credits"
              >
                {{ $t('credits.show') }}
              </RouterLink>
            </div>
          </div>
        </div>
      </transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { shortcutsOpen } from '@/composables/useAppShortcuts'
import BaseModal from '@/components/BaseModal.vue'
import EncryptionSetup from '@/components/EncryptionSetup.vue'
import EncryptionUnlockForm from '@/components/EncryptionUnlockForm.vue'
import ImmichSettings from '@/components/ImmichSettings.vue'
import ProgressBar from '@/components/ProgressBar.vue'
import { useBackupStore } from '@/stores/backup'
import MapSettings from '@/components/MapSettings.vue'
import SavedPlacesSettings from '@/components/SavedPlacesSettings.vue'
import WritingReminderSettings from '@/components/WritingReminderSettings.vue'
import { turnOffReminder } from '@/utils/writingReminder'
import router from '@/router'
import { docSection } from '@/data/docs'
import db from '../services/db'
import { forgetFolder } from '../services/backupFolder'
import EncryptionSettings from '../components/EncryptionSettings.vue'
import LockScreenSettings from '@/components/LockScreenSettings.vue'
import BackupSettings from '../components/BackupSettings.vue'
import BookExportSettings from '../components/BookExportSettings.vue'
import ImportSettings from '../components/ImportSettings.vue'
import ChangelogList from '../components/ChangelogList.vue'
import DocsLink from '../components/DocsLink.vue'
import LegalLinks from '../components/LegalLinks.vue'
import SafetyCheck from '../components/SafetyCheck.vue'
import { useSafetyStore } from '../stores/safety'
import SyncCodeModal from '../components/SyncCodeModal.vue'
import SyncDevices from '../components/SyncDevices.vue'
import SyncScanModal from '../components/SyncScanModal.vue'
import type { SyncSetup } from '@/utils/syncSetup'
import { useConfigStore } from '../stores/config'
import { deviceTimeZone, homeTimeZone } from '../utils/entryTime'
import type { TimeFormat } from '../utils/timeFormat'
import {
  TrashIcon,
  XMarkIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  QrCodeIcon,
} from '@heroicons/vue/24/outline'
import { computedAsync, useDark } from '@vueuse/core'
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import { useConfirmSecurityChange, useShowLocked } from '@/composables/useConfirmPin'
import { RouterLink, useRoute } from 'vue-router'
import { useHideLocked } from '@/composables/useHideLocked'
import { useLockStore } from '../stores/lock'
import { checkForUpdates } from '@/pwa'
import { newVersion } from '@/release'
import { newestVersion, selfHosted } from '@/selfHost'
import UpdateDot from '@/components/UpdateDot.vue'
import UpdateNotice from '@/components/UpdateNotice.vue'
import { useDialogStore } from '../stores/dialog'
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n()
const backup = useBackupStore()

const config = useConfigStore()
const lock = useLockStore()
const safety = useSafetyStore()
const dialogStore = useDialogStore()
const isDark = useDark()

const TABS = ['general', 'safety', 'sync', 'security', 'backup', 'data', 'system']
const route = useRoute()
// In the address, so the shield in the menu can link to its tab
const activeTab = computed({
  get: () => (TABS.includes(route.query.tab as string) ? (route.query.tab as string) : 'general'),
  set: (tab: string) => {
    router.replace({ query: tab === 'general' ? {} : { tab } })
  },
})

/** Like picking a tab, but Back returns to the current one. */
const openTab = (tab: string) => router.push({ query: { tab } })

const tabBar = ref<HTMLElement | null>(null)
watch(
  activeTab,
  () => {
    const active = tabBar.value?.querySelector<HTMLElement>('[aria-current]')
    if (!tabBar.value || !active) return
    // Phones don't have room for all tabs
    tabBar.value.scrollLeft =
      active.offsetLeft - (tabBar.value.clientWidth - active.offsetWidth) / 2
  },
  { flush: 'post' },
)
// Better approach for tabs labels:
const getTabLabel = (id: string) => {
  switch (id) {
    case 'general':
      return t('settings.general.title')
    case 'safety':
      return t('safety.title')
    case 'sync':
      return t('settings.sync.title')
    case 'security':
      return t('nav.security')
    case 'backup':
      return t('backup.title')
    case 'data':
      return t('nav.data')
    case 'system':
      return t('nav.system')
    default:
      return id
  }
}

const tabsWithLabels = computed(() => TABS.map((id) => ({ id, label: getTabLabel(id) })))

const isChecking = ref(false)
const showUpToDate = ref(false)

const handleCheckForUpdates = async () => {
  isChecking.value = true
  showUpToDate.value = false

  try {
    await Promise.all([checkForUpdates(), new Promise((resolve) => setTimeout(resolve, 800))])

    // On a server that hasn't got the newest version, nothing is up to date
    if (!newVersion.value) {
      showUpToDate.value = true
      setTimeout(() => {
        showUpToDate.value = false
      }, 3000)
    }
  } catch (e) {
    console.error('Update check failed', e)
  } finally {
    isChecking.value = false
  }
}

const localInfo = ref<Record<string, unknown> | null>(null)

const remoteUrl = computed({
  get: () => config.remoteUrl,
  set: (val: string) => config.saveRemoteUrl(val),
})

const remoteUsername = computed({
  get: () => config.remoteUsername,
  set: (val: string) => config.saveRemoteCredentials(val, config.remotePassword),
})

const remotePassword = computed({
  get: () => config.remotePassword,
  set: (val: string) => config.saveRemoteCredentials(config.remoteUsername, val),
})

const syncCodeOpen = ref(false)
const syncScanOpen = ref(false)
const scanned = ref(false)

const handleSyncScanned = async (setup: SyncSetup) => {
  syncScanOpen.value = false
  await config.applySyncSetup(setup)
  scanned.value = true
}

const remoteInfo = ref<Record<string, unknown> | null>(null)

// Index (design) documents are built on each device and may be refused by
// the server, so the document counts leave them out.
// The local count is counted from the documents themselves: the browser
// database's own doc_count leaves out documents that arrived with photos.
const localDocCount = ref(0)
let localCountedAt: unknown = null
const remoteDesignDocs = ref(0)
let remoteDesignCountedAt: unknown = null
const remoteDocCount = computed(
  () => ((remoteInfo.value?.doc_count as number) ?? 0) - remoteDesignDocs.value,
)

const checkingSync = ref(false)
const syncCheckMessage = ref('')
const syncCheckOk = ref(false)

/** Compares every document with the server by id and revision. */
async function checkSync() {
  checkingSync.value = true
  syncCheckMessage.value = ''
  try {
    const result = await safety.compareWithServer()
    const pending = result.onlyLocal.length + result.differentRev.length
    syncCheckOk.value = pending === 0 && result.onlyRemote.length === 0
    if (syncCheckOk.value) {
      syncCheckMessage.value = t('settings.sync.checkOk', { n: result.local })
    } else {
      console.warn('Sync check', result)
      syncCheckMessage.value = t('settings.sync.checkPending', {
        missing: result.onlyLocal.length,
        different: result.differentRev.length,
        extra: result.onlyRemote.length,
      })
    }
  } catch (e) {
    console.error('Sync check failed', e)
    syncCheckOk.value = false
    syncCheckMessage.value = t('settings.sync.checkFailed')
  } finally {
    checkingSync.value = false
  }
}

const parseSeq = (seq: unknown) => {
  return typeof seq === 'string' ? seq.split('-')[0] : seq
}

// Only ask the server for stats once sync is on and it accepted the login.
// Polling while sync is off sent a failed login every second (and one per
// keystroke while typing the password), which tripped CouchDB's lockout.
const remoteStatsAllowed = () =>
  config.syncEnabled && ['connected', 'active', 'paused'].includes(config.syncStatus)

const fetchStats = async () => {
  const local = (await db.info()) as unknown as Record<string, unknown>
  // Recount only when something changed on this device
  if (local.update_seq !== localCountedAt) {
    localDocCount.value = await db.countLocalDocs()
    localCountedAt = local.update_seq
  }
  localInfo.value = local
  if (!remoteUrl.value || !remoteStatsAllowed()) {
    remoteInfo.value = null
    return
  }
  try {
    const info = (await db.getRemoteInfo(
      remoteUrl.value,
      remoteUsername.value,
      remotePassword.value,
    )) as unknown as Record<string, unknown>
    info.update_seq = parseSeq(info.update_seq)
    info.purge_seq = parseSeq(info.purge_seq)
    // Recount the server's design docs only when its document count changes
    if (info.doc_count !== remoteDesignCountedAt) {
      remoteDesignDocs.value = await db.countDesignDocs('remote')
      remoteDesignCountedAt = info.doc_count
    }
    remoteInfo.value = info
  } catch (err) {
    console.error('Error fetching remote db info:', err)
    remoteInfo.value = null
  }
}

let statsInterval: ReturnType<typeof setInterval>

onMounted(() => {
  fetchStats()
  statsInterval = setInterval(fetchStats, 1000)
})

onUnmounted(() => {
  clearInterval(statsInterval)
})

const version = __APP_VERSION__

const typewriter = computed({
  get: () => config.typewriterMode,
  set: (val: boolean) => config.saveTypewriterMode(val),
})

const hideLocked = useHideLocked()
const showLocked = useShowLocked()
const confirmSecurityChange = useConfirmSecurityChange()
async function toggleLocked(event: Event): Promise<void> {
  const box = event.target as HTMLInputElement
  const show = box.checked
  box.checked = lock.entriesUnlocked // until the PIN is entered
  await (show ? showLocked() : hideLocked())
}

const isCardView = computed({
  get: () => config.timelineViewMode === 'cards',
  set: (val: boolean) => config.saveTimelineViewMode(val ? 'cards' : 'list'),
})

const availableFonts = [
  { id: 'serif', label: 'Classic' },
  { id: 'ibm-plex', label: 'Plex' },
  { id: 'sans', label: 'Modern' },
]

const selectedFont = computed({
  get: () => config.font,
  set: (val: string) => config.saveFont(val),
})

const availableLanguages = [
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
]

const selectedLanguage = computed({
  get: () => config.language,
  set: (val: string) => config.saveLanguage(val),
})

const selectedTimeZone = computed({
  get: () => homeTimeZone.value || deviceTimeZone(),
  set: (val: string) => config.saveHomeTimeZone(val),
})
// Browsers list only one name of each zone, and not always the one in use
const timeZones = computed(() => {
  // In every current browser, but not in the TypeScript library this app targets
  const { supportedValuesOf } = Intl as unknown as { supportedValuesOf?(key: string): string[] }
  const known = supportedValuesOf?.('timeZone') ?? []
  return [...new Set([...known, deviceTimeZone(), selectedTimeZone.value])].sort()
})

const timeFormats: TimeFormat[] = ['auto', '24h', '12h']

const resetDiary = async () => {
  const confirmed = await dialogStore.confirmDialog(
    t('settings.data.confirmReset'),
    t('settings.data.resetTitle'),
  )

  if (confirmed) {
    try {
      await db.reset()
      await forgetFolder().catch((e) => console.warn('Failed to forget the backup folder', e))
      await turnOffReminder().catch((e) => console.warn('Failed to turn off the reminder', e))
      localStorage.removeItem('memoir_unsynced_ids')
      // Start the app afresh. The stores still hold the old PIN key, diary keys
      // and sync state, and the reset dropped the listeners that notice when a
      // synced diary turns out to be encrypted.
      window.location.replace(router.resolve('/').href)
    } catch (e) {
      console.error('Failed to reset diary', e)
      dialogStore.alert(t('settings.data.failedToReset'))
    }
  }
}

const quota = computedAsync(async () => {
  if (navigator.storage && navigator.storage.estimate) {
    const estimation = await navigator.storage.estimate()
    return estimation
  } else {
    console.error('StorageManager not found')
  }
})

function humanFileSize(size: number) {
  const i = size == 0 ? 0 : Math.floor(Math.log(size) / Math.log(1024))
  return +(size / Math.pow(1024, i)).toFixed(2) * 1 + ' ' + ['B', 'kB', 'MB', 'GB', 'TB'][i]
}

const pin = ref('')
const confirmPin = ref('')
const timeout = computed({
  get: () => lock.lockTimeout,
  set: (val: number) => lock.setLockTimeout(val),
})
const savePin = async () => {
  if (pin.value && pin.value === confirmPin.value) {
    await lock.setPin(pin.value)
    pin.value = ''
    confirmPin.value = ''
  } else {
    dialogStore.alert('PINs do not match')
  }
}

const handleRemovePin = async () => {
  // It protects the key on this device
  if (config.syncEnabled || backup.interval) {
    dialogStore.alert(t('settings.security.removePinFirst'))
    return
  }
  const confirmed = await dialogStore.confirmDialog(
    t('settings.security.removePinConfirm'),
    t('settings.security.removePin'),
  )

  if (confirmed && (await confirmSecurityChange())) {
    try {
      await lock.clearPin()
      await config.disableSync()
    } catch (e) {
      console.error('Failed to remove PIN', e)
      dialogStore.alert('Failed to remove PIN')
    }
  }
}

const showPasskeySetup = ref(false)
const setupPasskeyPin = ref('')

const handleEnablePasskey = async () => {
  if (!(await lock.checkPin(setupPasskeyPin.value))) {
    dialogStore.alert('Invalid PIN')
    return
  }

  const result = await lock.registerBiometrics(setupPasskeyPin.value)
  if (result === 'failed') {
    const detail = lock.biometricSetupError
    dialogStore.alert(
      detail
        ? `${t('settings.security.passkeyFailed')}\n\n${t('settings.security.passkeyErrorDetail', { detail })}`
        : t('settings.security.passkeyFailed'),
    )
    return
  }
  showPasskeySetup.value = false
  setupPasskeyPin.value = ''
  dialogStore.alert(
    t(result === 'ok' ? 'settings.security.passkeyEnabled' : 'settings.security.passkeyNoPrf'),
  )
}

const handleDisablePasskey = async () => {
  await lock.removeBiometrics()
}
</script>
