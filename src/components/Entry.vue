<!-- eslint-disable vue/multi-word-component-names -->
<template>
  <div
    ref="entryEl"
    class="entry-container diary-font relative"
    :class="{
      'entry-content-editing': isEditingContent,
      'locked-entry': isHidden,
      'restricted-entry': entry.restricted,
      'is-drawer': isDrawer,
      'is-selecting': isSelecting,
      'is-typing': isTyping,
      'title-away': isTitleAway,
    }"
    @keydown="handleTyping"
    @mousemove="handleMouseMove"
  >
    <!-- Timeline marker -->
    <div
      class="timeline-marker"
      :class="{
        'entry-content-editing': isEditingContent,
        'locked-entry': isHidden,
        'restricted-entry': entry.restricted,
      }"
    ></div>

    <!-- Shorter while selecting, so more entries fit on the screen -->
    <div
      :class="{ 'isolate max-h-40 overflow-hidden rounded-xl px-2 pb-2': isSelecting }"
      :inert="isSelecting || undefined"
    >
      <span ref="top" class="absolute top-0 h-px w-px" aria-hidden="true"></span>
      <div ref="controls" class="entry-controls" :class="{ 'menu-open': showMoreMenu }">
        <button
          type="button"
          class="entry-date text-left cursor-pointer pointer-coarse:min-h-11 hover:opacity-80 transition-opacity"
          :class="
            isDrawer ? 'font-medium' : 'whitespace-nowrap overflow-hidden text-ellipsis'
          "
          :title="formattedDate"
          :aria-label="`${$t('entry.changeDate')}: ${formattedDate}`"
          aria-haspopup="dialog"
          data-test="entry-date"
          @click="startEditingDate"
        >
          <!-- The day's heading has scrolled away -->
          <span v-if="isStuck && !isDrawer" data-test="entry-day"
            >{{ shortDay }}<template v-if="!showTime || !entry.timeUnknown">&nbsp;·&nbsp;</template></span
          >
          <template v-if="showTime">{{
            isDrawer
              ? entryDate(entry).toLocaleDateString(clockLocale, {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  ...(!entry.timeUnknown && { hour: '2-digit', minute: '2-digit' }),
                })
              : entry.timeUnknown
                ? ''
                : entryDate(entry).toLocaleTimeString(clockLocale, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
          }}</template>

          <span v-if="showTime && !entry.timeUnknown && foreignOffset(entry)" class="text-xs opacity-70 mr-1" data-test="entry-offset">{{
            foreignOffset(entry)
          }}</span>
          <CalendarDaysIcon
            class="inline-block"
            :class="{
              'max-md:hidden': !isDrawer && !entry.timeUnknown,
              'ml-1': showTime && (isDrawer || !entry.timeUnknown),
            }"
          />
        </button>
        <!-- Once the title has scrolled away, to remember what the text is about -->
        <button
          v-if="isTitleAway && shownTitle"
          type="button"
          class="title-line"
          :title="$t('entry.toTitle')"
          data-test="title-line"
          @mousedown.prevent
          @click="scrollToTitle"
        >
          {{ shownTitle }}
        </button>

        <span v-if="!isSelecting" class="main-controls ml-auto pointer-coarse:-mr-3 flex gap-x-2 pointer-coarse:gap-x-0 items-center">
          <!-- In focus mode the icons up to the "..." move into its menu -->
          <button
            v-if="!focusMode && immichFirst"
            @click="openImmich"
            class="tap-target"
            :title="$t('immich.addTo')"
            :aria-label="$t('immich.addTo')"
            data-test="immich-open"
          >
            <ImmichIcon />
          </button>
          <!-- Only hidden, because the menu uses its file input -->
          <label
            v-show="!focusMode && !immichFirst"
            :for="'file-input-' + entry._id"
            class="file-input tap-target cursor-pointer"
            :title="$t('common.addPhoto')"
          >
            <PhotoIcon />
            <input
              type="file"
              accept="image/*,audio/*"
              :id="'file-input-' + entry._id"
              :data-entry-id="entry._id"
              ref="file-input"
              @input="handleFileInput"
              class="hidden"
            />
          </label>

          <button
            v-if="!fewIcons"
            @click="openRecorder"
            class="tap-target text-text-light"
            :title="$t('common.recordAudio')"
            data-test="audio-open"
          >
            <MicrophoneIcon />
          </button>

          <button
            v-if="!fewIcons"
            @click="toggleFavorite"
            class="tap-target text-text-light"
            :title="entry.favorite ? $t('common.unfavorite') : $t('common.favorite')"
            data-test="favorite-toggle"
          >
            <StarIconSolid v-if="entry.favorite" class="text-yellow-400" />
            <StarIcon v-else class="hover:text-yellow-400" />
          </button>

          <!-- On the narrowest phones only in the menu, or the time is cut off -->
          <button
            v-if="!fewIcons"
            @click="showLocationPicker = true"
            class="tap-target"
            :class="[
              entry.location ? 'text-amber-600 dark:text-amber-500' : 'text-text-light',
              { 'max-[24rem]:!hidden': !isDrawer },
            ]"
            :title="$t('common.setLocation')"
            :aria-label="$t('common.setLocation')"
            data-test="location-open"
          >
            <MapPinIcon />
          </button>

          <button
            v-if="!isHidden && !fewIcons"
            @click="showTagModal = true"
            class="tap-target text-text-light"
            :title="$t('common.editTags')"
            :aria-label="$t('common.editTags')"
            data-test="tags-open"
          >
            <TagIcon />
          </button>

          <div ref="moreMenuRef" class="relative">
            <button
              @mousedown="keepKeyboard"
              @click.stop="showMoreMenu = !showMoreMenu"
              class="tap-target text-text-light"
              :title="$t('common.moreOptions')"
              :aria-label="$t('common.moreOptions')"
              data-test="entry-more-open"
            >
              <EllipsisHorizontalIcon class="w-5 h-5" />
            </button>

            <div
              v-if="showMoreMenu"
              class="absolute right-0 mt-2 min-w-[220px] font-sans max-md:max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-[var(--color-background)] shadow-lg z-40 py-1"
            >
              <!-- On phones they are always there -->
              <FormatBarToggle
                v-if="isEditingContent"
                class="max-md:hidden"
                @click="showMoreMenu = false; editorRef?.focus()"
              />
              <button
                v-if="isEditingContent"
                class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                :aria-pressed="spellCheck"
                data-test="menu-spellcheck"
                @mousedown.prevent
                @click="spellCheck = !spellCheck; showMoreMenu = false"
              >
                <CheckBadgeIcon class="w-4 h-4" :class="{ 'text-green-500': spellCheck }" />
                <span>{{ $t(spellCheck ? 'common.disableSpellcheck' : 'common.enableSpellcheck') }}</span>
              </button>

              <!-- One source of photos has the icon, the other is here. Focus mode has no icons. -->
              <button
                v-if="config.immichAuth && (focusMode || !immichFirst)"
                @click="openImmichFromMenu"
                class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                data-test="menu-immich"
              >
                <ImmichIcon class="w-4 h-4" />
                <span>{{ $t('immich.addTo') }}</span>
              </button>

              <button
                v-if="focusMode || immichFirst"
                @click="choosePhotoFromMenu"
                class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                data-test="menu-photo"
              >
                <PhotoIcon class="w-4 h-4" />
                <span>{{ $t(config.immichAuth ? 'immich.upload' : 'common.addPhoto') }}</span>
              </button>

              <!-- Where there are no icons for these; otherwise the icon is enough -->
              <template v-if="fewIcons">
                <button
                  @click="openRecorderFromMenu"
                  class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  data-test="menu-audio"
                >
                  <MicrophoneIcon class="w-4 h-4" />
                  <span>{{ $t('common.recordAudio') }}</span>
                </button>

                <button
                  @click="toggleFavoriteFromMenu"
                  class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  data-test="menu-favorite"
                >
                  <StarIconSolid v-if="entry.favorite" class="w-4 h-4 text-yellow-400" />
                  <StarIcon v-else class="w-4 h-4" />
                  <span>{{ $t(entry.favorite ? 'common.unfavorite' : 'common.favorite') }}</span>
                </button>

                <button
                  v-if="!isHidden"
                  @click="openTagModalFromMenu"
                  class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  data-test="menu-tags"
                >
                  <TagIcon class="w-4 h-4" />
                  <span>{{ $t('common.editTags') }}</span>
                </button>
              </template>

              <!-- Also on the narrowest phones, where the icon is hidden -->
              <button
                v-if="fewIcons || !isDrawer"
                @click="openLocationPickerFromMenu"
                class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                :class="{ 'min-[24rem]:hidden': !fewIcons }"
                data-test="location-picker-open"
              >
                <MapPinIcon class="w-4 h-4" />
                <span>{{ $t('common.setLocation') }}</span>
              </button>

              <button
                @click="toggleMilestoneFromMenu"
                class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                data-test="milestone-toggle"
              >
                <FlagIconSolid v-if="entry.milestone" class="w-4 h-4" />
                <FlagIcon v-else class="w-4 h-4" />
                <span>{{ $t(entry.milestone ? 'milestones.unmark' : 'milestones.mark') }}</span>
              </button>

              <button
                @click="toggleRestrictedFromMenu"
                class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                data-test="restrict-toggle"
              >
                <LockClosedIcon v-if="entry.restricted" class="w-4 h-4" />
                <LockOpenIcon v-else class="w-4 h-4" />
                <span>{{
                  entry.restricted ? $t('common.unrestrict') : $t('common.restrict')
                }}</span>
              </button>

              <button
                v-if="selection"
                @click="selectFromMenu"
                class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                data-test="select-entries"
              >
                <CheckCircleIcon class="w-4 h-4" />
                <span>{{ $t('selection.start') }}</span>
              </button>

              <button
                v-if="offersRawData"
                @click="openRawDataFromMenu"
                class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                data-test="menu-raw-data"
              >
                <CodeBracketIcon class="w-4 h-4" />
                <span>{{ $t('rawData.show') }}</span>
              </button>

              <button
                @click="deleteEntryFromMenu"
                class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
              >
                <TrashIcon class="w-4 h-4" />
                <span>{{ $t('common.delete') }}</span>
              </button>
            </div>
          </div>

          <div
            class="sync-status-indicator not-prose text-text-light flex items-center"
            :aria-label="!isSynced ? $t('common.pendingSync') : $t('settings.sync.title')"
          >
            <CloudArrowUpIcon
              v-if="!isSynced"
              class="w-4 h-4"
              :class="'text-amber-600 dark:text-amber-400 no-global-icon-hover'"
            />
            <CheckCircleIcon
              v-else
              class="w-4 h-4 text-green-600 dark:text-green-400 no-global-icon-hover"
            />
          </div>
        </span>
      </div>

      <div v-if="showRecorder" class="not-prose my-4 flex flex-col items-center">
        <div
          class="flex items-center gap-4 p-4 border dark:border-gray-700 rounded-lg shadow-md bg-white dark:bg-gray-800/50"
        >
          <button
            @click="toggleRecord"
            :disabled="recorderState === 'saving'"
            :aria-label="$t(recorderLabelKey)"
            :title="$t(recorderLabelKey)"
            :class="[
              'w-16 h-16 rounded-full flex items-center justify-center transition-all',
              recorderState === 'recording'
                ? 'bg-red-500 text-white shadow-lg shadow-red-500/50'
                : recorderState === 'paused'
                  ? 'bg-gray-200 dark:bg-gray-700 text-yellow-500'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300',
            ]"
            data-test="record-toggle"
          >
            <MicrophoneIcon
              v-if="recorderState !== 'recording'"
              class="w-8 h-8 scale-125"
            />
            <PauseIcon v-else class="w-8 h-8 scale-125" />
          </button>
          <button
            @click="stopRecording"
            :disabled="recorderState === 'saving'"
            :aria-label="$t(isRecordingActive ? 'entry.saveRecording' : 'common.close')"
            :title="$t(isRecordingActive ? 'entry.saveRecording' : 'common.close')"
            class="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
            data-test="record-stop"
          >
            <StopIcon class="w-5 h-5 scale-125" />
          </button>
          <label
            class="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors cursor-pointer"
            :title="$t('common.uploadAudio')"
            data-test="audio-upload"
          >
            <ArrowUpTrayIcon class="w-5 h-5" />
            <input
              type="file"
              accept="audio/*"
              class="hidden"
              data-test="audio-upload-input"
              @change="handleAudioFileInput"
            />
          </label>
          <div class="w-20 h-2 bg-gray-200 dark:bg-gray-700 rounded overflow-hidden">
            <div
              class="h-full bg-green-500 transition-all duration-75"
              :style="{ width: recordingLevel * 100 + '%' }"
            ></div>
          </div>
        </div>
        <div v-if="isRecordingActive" class="mt-2 text-sm text-gray-500 dark:text-gray-400">
          {{ formattedRecordingTime }}
        </div>
        <p
          v-if="isMicrophoneSilent"
          class="mt-2 max-w-xs text-center text-sm text-amber-700 dark:text-amber-400"
          role="status"
          data-test="recorder-silent"
        >
          {{ $t('entry.microphoneSilent') }}
        </p>
      </div>
      <div
        v-if="isHidden"
        class="flex flex-col items-center gap-2 text-center p-4"
        data-test="entry-locked-container"
      >
        <h2 v-if="entry.title || entry.milestone" class="prose prose-lg dark:prose-invert">
          <FlagIconSolid
            v-if="entry.milestone"
            class="milestone-flag"
            role="img"
            :aria-label="$t('milestones.one')"
            data-test="entry-milestone"
          />
          {{ entry.title }}
        </h2>
        <button
          @click="showLocked"
          class="btn-secondary gap-2"
          data-test="entry-locked"
        >
          <LockOpenIcon class="w-5 h-5" />
          <span>{{ $t('entry.unlockEntry') }}</span>
        </button>
      </div>
      <div v-else>
        <!-- Entry title -->
        <div ref="title" class="entry-title prose dark:prose-invert prose-lg" @click="startEditingTitle">
          <!-- While the entry is being edited the header stays a text field, so
               moving between header and text is a plain focus change. -->
          <textarea
            v-if="isEditing"
            v-model="editedTitle"
            @blur="handleTitleBlur"
            @keydown.enter="handleTitleEnter"
            @keydown.down="handleTitleDown"
            @keydown.escape.stop.prevent="cancelTitleEdit"
            ref="title-input"
            rows="1"
            enterkeyhint="next"
            :placeholder="placeholderTitle"
            :aria-label="placeholderTitle"
            data-test="title-input"
            class="title-input block w-full resize-none bg-transparent focus:outline-none"
          ></textarea>

          <h2
            tabindex="0"
            @keyup.enter="startEditingTitle"
            v-else-if="entry.title || entry.milestone || entry.restricted"
          >
            <!-- Here, as the row of icons above has no room left on a phone -->
            <LockedMark
              v-if="entry.restricted"
              class="locked-mark"
            />
            <FlagIconSolid
              v-if="entry.milestone"
              class="milestone-flag"
              role="img"
              :aria-label="$t('milestones.one')"
              data-test="entry-milestone"
            />
            {{ entry.title }}
          </h2>

          <!-- Here because the title sticks: below it, scrolling to the entry hides it -->
          <p
            v-if="isEditing && restoredNote"
            class="not-prose mt-2 text-sm"
            :class="
              restoredNote.outdated
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-gray-500 dark:text-gray-400'
            "
            role="status"
            data-test="draft-restored"
            @click.stop
          >
            {{ $t('entry.draftRestored', { date: restoredNote.date }) }}
            <template v-if="restoredNote.outdated">{{ $t('entry.draftOutdated') }}</template>
          </p>
        </div>

        <div v-if="entry.location?.address" class="flex items-center gap-2 mt-1">
          <button
            type="button"
            @click="toggleLocationMap"
            data-test="location-toggle"
            class="flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 cursor-pointer hover:text-amber-600 dark:hover:text-amber-500 transition-colors max-w-full"
            :title="entry.location.address"
          >
            <MapPinIcon class="w-4 h-4 shrink-0" />
            <span class="truncate">{{ locationDisplay }}</span>
          </button>
        </div>

        <!-- Entry content -->
        <div class="entry-body prose dark:prose-invert prose-lg">
          <!-- <span class="columns-1 columns-2 columns-3"></span> -->
          <div
            v-if="showLocationMap && entry.location"
            style="aspect-ratio: 3/2; height: auto; width: 100%; min-height: 0"
            class="not-prose mb-5 dark:border-neutral-500 border-amber-50 border-4 rounded-lg"
          >
            <EntryLocationMap :location="entry.location" />
          </div>
          <div v-else-if="displayedImageObjects.length >= 1" class="entry-pictures not-prose mb-5">
            <SmartCollage :images="displayedImageObjects" :gap="18" :borderRadius="10">
              <template #default="{ image }">
                <div
                  v-if="image.placeholder"
                  class="w-full h-full bg-gray-300 animate-pulse rounded-lg"
                  data-test="image-upload-placeholder"
                ></div>
                <EntryImage v-else :entry="entry" :image="image.alt || ''" smart-crop />
              </template>
            </SmartCollage>
          </div>
          <div
            v-else-if="imageAttachments.length"
            style="height: 450px; width: 100%; min-height: 0"
            class="not-prose mb-5"
          ></div>

          <div v-if="audioClips.length" class="not-prose mb-5 flex flex-col gap-4">
            <div v-for="clip in audioClips" :key="clip.name" data-test="audio-clip">
              <!-- Apart from the player, where a tap on the trash icon is easy to get wrong -->
              <div class="flex items-center justify-between gap-2 pl-3 mb-1">
                <div class="min-w-0 flex-1 text-gray-600 dark:text-gray-300">
                  <AttachmentTitle
                    :entry="entry"
                    :name="clip.name"
                    :placeholder="$t('attachments.addTitle')"
                    :fallback="formatAudioLabel(clip.name)"
                    editable
                  />
                  <p
                    v-if="entry.attachmentTitles?.[clip.name]"
                    class="text-xs text-gray-500 dark:text-gray-400 break-words"
                    data-test="audio-file-label"
                  >
                    {{ formatAudioLabel(clip.name) }}
                  </p>
                </div>
                <InlineDelete
                  class="shrink-0 text-text-light"
                  :label="$t('attachments.deleteRecording')"
                  :action="() => entriesStore.deleteEntryAttachment(entry._id, clip.name)"
                  data-test="audio-delete"
                />
              </div>
              <button
                v-if="!clip.url"
                type="button"
                class="btn-secondary w-full"
                data-test="audio-retry"
                @click="loadAudioClips"
              >
                {{ $t('entry.audioNotLoaded') }}
              </button>
              <audio
                v-else
                :src="clip.url"
                controls
                class="w-full"
                @loadedmetadata="fixMissingDuration"
              ></audio>
            </div>
          </div>

          <EntryEditor
            v-if="isEditingContent"
            ref="editor"
            v-model="editedEntry.content!"
            v-model:jsonValue="editedEntry.contentJSON"
            :placeholder="$t('entry.writeThoughts')"
            @done="handleDone"
            @cancel="cancelContentEdit"
            @paste="handleImagePaste"
            :in-drawer="isDrawer"
            leave-up
            @up="goToTitle"
            :add-tag="addPendingTag"
            :remove-tag="removePendingTag"
            @text="writtenText = $event"
            :entryId="entry._id"
            :clicked-at="clickedAt"
            :name="entryName"
          />
          <div
            v-else
            class="entry-content-wrapper"
            tabindex="0"
            ref="content-wrapper"
            @click="beginContentEdit"
            @blur="closeIdleTitle"
          >
            <div v-if="entry.content" class="relative">
              <div ref="content" class="entry-content" :style="clampStyle" v-html="safeContent" />
              <!-- Takes up its own room below the text, and fades only the text: lying
                   over the tags, it would hide them and take their clicks -->
              <button
                v-if="showToggle"
                type="button"
                data-test="content-toggle"
                class="relative w-full text-center text-sm text-gray-500 cursor-pointer flex items-end justify-center pb-2"
                :class="
                  displayState === 'collapsed'
                    ? 'h-40 -mt-30 bg-gradient-to-t from-[var(--color-background-mute)] from-25%'
                    : 'h-10'
                "
                @click.stop="toggleContentDisplay"
              >
                <span
                  class="px-3 py-0.5 rounded-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 shadow-sm"
                  >{{ toggleLabel }}</span
                >
              </button>
            </div>
            <span v-else class="text-center dark:text-neutral-600 text-gray-300">
              <div class="pt-20">{{ $t(entry.isEncrypted ? 'entry.encrypted' : 'entry.thisSpaceBlank') }}</div>
            </span>
          </div>
          <div
            v-if="savedTags.length || pendingTags.length || offersTags"
            class="mt-2 flex flex-wrap gap-2 text-sm empty:hidden"
          >
            <template v-for="tag in savedTags" :key="tag">
              <RouterLink
                v-if="pagesStore.byTag.get(tag)"
                :to="pageRoute(pagesStore.byTag.get(tag)!._id)"
                class="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100 hover:bg-amber-200 dark:hover:bg-amber-900/70 no-underline"
                :title="fullTag(tag)"
                data-test="tag-page-link"
              >
                <PageKindIcon :kind="pagesStore.byTag.get(tag)!.kind" />
                {{ labelOf(tag) }}
              </RouterLink>
              <!-- The names of tags that can't be decrypted aren't known -->
              <span
                v-else-if="entry.isEncrypted"
                class="px-2 py-1 bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded"
              >
                {{ tag }}
              </span>
              <TagMenu
                v-else
                :tag="tag"
                @show="showTagged(tag)"
                @remove="removeTag(tag)"
                @rename="openTagDialog('rename', tag)"
                @collect="openTagDialog('collect', tag)"
              />
            </template>
            <!-- Added while writing: saved with the text, until then easy to take back -->
            <span
              v-for="tag in pendingTags"
              :key="'pending-' + tag"
              class="inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded"
              :class="
                pagesStore.byTag.get(tag)
                  ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
              "
              :title="fullTag(tag)"
              data-test="pending-tag"
            >
              <PageKindIcon
                v-if="pagesStore.byTag.get(tag)"
                :kind="pagesStore.byTag.get(tag)!.kind"
              />
              {{ labelOf(tag) }}
              <button
                type="button"
                class="p-0.5 pointer-coarse:p-2 rounded hover:bg-black/10 dark:hover:bg-white/10"
                :title="$t('common.removeTag')"
                :aria-label="$t('common.removeTag')"
                @mousedown.prevent
                @click="removePendingTag(tag)"
              >
                <XMarkIcon />
              </button>
            </span>
            <!-- In the same row, so an added one becomes a tag where it is and nothing moves -->
            <MentionedTags
              v-if="offersTags"
              :text="mentionText"
              :before="textBeforeEdit"
              :except="[...allTags, ...declinedTags]"
              :time="entryTime(entry)"
              @add="addSuggestedTag"
            />
          </div>
        </div>
        <TagModal v-if="showTagModal" :entry-id="entry._id" :tags="entry.tags" @close="showTagModal = false" />
        <RawEntryModal
          v-if="showRawData"
          :entry-id="entry._id"
          :rev="entry._rev"
          @close="showRawData = false"
        />
        <EntryDateModal
          v-if="showDatePicker"
          :timestamp="entryTime(entry)"
          :time-unknown="entry.timeUnknown"
          :created="entry.createdAt"
          :modified="entry.modifiedAt"
          :imported-from="entry.importedFrom"
          @close="showDatePicker = false"
          @save="saveDate"
        />
        <!-- Not in the tag's menu, which goes when the tag is renamed or gets a collection -->
        <RenameTagModal
          v-if="tagDialog?.action === 'rename'"
          :tag="tagDialog.tag"
          :count="tagDialog.count"
          @close="tagDialog = null"
        />
        <NewPageModal
          v-if="tagDialog?.action === 'collect'"
          :initial-tag="tagDialog.tag"
          :tag-counts="new Map([[tagDialog.tag, tagDialog.count]])"
          @close="tagDialog = null"
          @created="tagDialog = null"
        />
        <ImmichPickerModal
          v-if="showImmichPicker && config.immichAuth"
          :auth="config.immichAuth"
          :entry="entry"
          @close="closeImmichPicker"
        />
        <LocationPickerModal
          v-if="showLocationPicker"
          :initial-location="entry.location"
          @close="showLocationPicker = false"
          @select="updateLocation"
        />
      </div>
    </div>
    <EntryTick v-if="!isDrawer" :entry="entry" />
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  shallowRef,
  nextTick,
  computed,
  defineAsyncComponent,
  useTemplateRef,
  watch,
  onMounted,
  onBeforeUnmount,
  type CSSProperties,
} from 'vue'
import { photoMoment, type ImmichPhoto } from '../services/immich'
import { useConfigStore } from '../stores/config'
import { useEntriesStore } from '../stores/entries'
import { useI18n } from 'vue-i18n'
import EntryEditor from './EntryEditor.vue'
import EntryTick from './EntryTick.vue'
import { useEntrySelection } from '@/composables/useEntrySelection'
import type { Entry, MediaAttachment, EntryLocation } from '../types'
import { useMediaQuery, useToggle, useIntersectionObserver, onClickOutside } from '@vueuse/core'
import { loadImage } from '@/utils/imageAnalysis'
import {
  CalendarDaysIcon,
  CheckBadgeIcon,
  TrashIcon,
  PhotoIcon,
  ArrowUpTrayIcon,
  MapPinIcon,
  MicrophoneIcon,
  PauseIcon,
  StopIcon,
  StarIcon,
  TagIcon,
  CheckCircleIcon,
  LockOpenIcon,
  LockClosedIcon,
  CloudArrowUpIcon,
  CodeBracketIcon,
  EllipsisHorizontalIcon,
  FlagIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline'
import { FlagIcon as FlagIconSolid, StarIcon as StarIconSolid } from '@heroicons/vue/24/solid'
import { pictureErrorKey } from '../utils/pictureError'
import { askForPhotoDetails, offerPhotoDetails } from '../utils/photoDetails'
import { asAudioBlob, isAudioAttachment } from '../utils/audioAttachment'
import { toBlob } from '../utils/toBlob'
import { useAudioRecorder } from '@/composables/useAudioRecorder'
import { focusMode } from '@/composables/useFocusMode'
import FormatBarToggle from './FormatBarToggle.vue'
import { sanitizeEntryHtml } from '../utils/sanitizeHtml'
import { localDateKey } from '../utils/localDate'
import { locationLabel } from '../utils/locationLabel'
import { scrollToEntry } from '../utils/scrollToEntry'
import { findTag } from '../utils/tags'
import { htmlToSearchText } from '../utils/textSearch'
import { entryPhotos } from '@/utils/entryPhotos'
import SmartCollage from './SmartCollage.vue'
import EntryImage from './EntryImage.vue'
import AttachmentTitle from './AttachmentTitle.vue'
import InlineDelete from './InlineDelete.vue'
import EntryLocationMap from './EntryLocationMap.vue'
import TagModal from './TagModal.vue'
import MentionedTags from './MentionedTags.vue'
import NewPageModal from './NewPageModal.vue'
import RenameTagModal from './RenameTagModal.vue'
import TagMenu from './TagMenu.vue'
import PageKindIcon from './PageKindIcon.vue'
import { usePagesStore } from '../stores/pages'
import { useShowTagged } from '@/composables/useShowTagged'
import { spellCheck } from '@/composables/useSpellCheck'
import { useTitleAway } from '@/composables/useTitleAway'
import { useTagDialog } from '@/composables/useTagDialog'
import { useTagLabel } from '@/composables/useTagLabel'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { pageRoute } from '../utils/pageRoute'
import EntryDateModal from './EntryDateModal.vue'
import LockedMark from './LockedMark.vue'
import ImmichIcon from './ImmichIcon.vue'
import ImmichPickerModal from './ImmichPickerModal.vue'
import LocationPickerModal from './LocationPickerModal.vue'
import { useConfirmPin, useShowLocked } from '@/composables/useConfirmPin'
import { useLockStore } from '@/stores/lock'
import { useDialogStore } from '@/stores/dialog'
import { useDraftsStore, type EntryDraft } from '@/stores/drafts'
import { startedEntries } from '@/utils/startedEntries'
import { editSession, confirmDiscard } from '@/utils/editSession'
import { overlayStack } from '@/utils/overlayStack'
import { clickedCaret, type ClickedCaret } from '@/utils/clickedCaret'

import { entryDate, entryTime, movedTo, foreignOffset } from '@/utils/entryTime'

// Rarely opened, so it isn't part of the main file
const RawEntryModal = defineAsyncComponent(() => import('./RawEntryModal.vue'))

interface CollageImage {
  src: string
  w?: number
  h?: number
  alt: string
  main?: boolean
  placeholder?: boolean
}

const props = withDefaults(
  defineProps<{ entry: Entry; forceExpanded?: boolean; isDrawer?: boolean }>(),
  {
    forceExpanded: false,
    isDrawer: false,
  },
)

const emit = defineEmits<{
  (e: 'activate', id: string): void
  (e: 'deactivate', id: string): void
}>()

const entriesStore = useEntriesStore()
const config = useConfigStore()
const pagesStore = usePagesStore()
const { labelOf, fullTag } = useTagLabel()
const lockStore = useLockStore()
const dialog = useDialogStore()
const { t, tm } = useI18n()
const clockLocale = useTimeLocale()
const editedEntry = ref<Partial<Entry>>({})
const showTagModal = ref(false)
const showImmichPicker = ref(false)
const showLocationMap = ref(false)
const showLocationPicker = ref(false)
const showMoreMenu = ref(false)
const showRawData = ref(false)
const moreMenuRef = useTemplateRef<HTMLElement>('moreMenuRef')

const isHidden = computed(() => props.entry.restricted && !lockStore.entriesUnlocked)

const showLocked = useShowLocked()
const confirmPin = useConfirmPin()

const isSynced = computed(() => {
  return entriesStore.isEntrySynced(props.entry._id)
})

const toggleRestricted = async (): Promise<void> => {
  // This uncovers a covered entry as well
  if (isHidden.value && !(await confirmPin())) return
  await entriesStore.updateEntry(props.entry._id, { restricted: !props.entry.restricted })
}

const toggleMilestoneFromMenu = async (): Promise<void> => {
  showMoreMenu.value = false
  await entriesStore.updateEntry(props.entry._id, { milestone: !props.entry.milestone })
}

const toggleRestrictedFromMenu = async (): Promise<void> => {
  await toggleRestricted()
  showMoreMenu.value = false
}

const choosePhotoFromMenu = (): void => {
  showMoreMenu.value = false
  fileInput.value?.click()
}

/** Whether the photo icon opens Immich; uploading is then in the menu */
const immichFirst = computed(() => !!config.immichAuth && config.immichFirst)

let hadPictures = false
const openImmichFromMenu = (): void => {
  showMoreMenu.value = false
  openImmich()
}

const openImmich = (): void => {
  hadPictures = imageAttachments.value.length > 0
  showImmichPicker.value = true
}

/**
 * Asks once for all added photos. The time is only offered with an entry's
 * first pictures and the place only if it has none, so adding more later
 * doesn't ask again.
 */
const closeImmichPicker = async (added: ImmichPhoto[]): Promise<void> => {
  showImmichPicker.value = false
  const { _id: id, location } = props.entry
  const time = hadPictures || !added[0] ? null : photoMoment(added[0])
  const place = location ? null : (added.find((photo) => photo.place)?.place ?? null)
  try {
    const details = await offerPhotoDetails(time, place, added.length)
    if (details) await entriesStore.updateEntry(id, details)
  } catch (error) {
    console.error('Failed to use photo details:', error)
    dialog.alert(t('entry.failedToSave'))
  }
}

const openRecorderFromMenu = (): void => {
  showMoreMenu.value = false
  openRecorder()
}

const toggleFavoriteFromMenu = async (): Promise<void> => {
  showMoreMenu.value = false
  await toggleFavorite()
}

const openTagModalFromMenu = (): void => {
  showTagModal.value = true
  showMoreMenu.value = false
}

const selection = useEntrySelection()
const isSelecting = computed(() => !props.isDrawer && !!selection?.active.value)

const selectFromMenu = async (): Promise<void> => {
  showMoreMenu.value = false
  await selection?.start(props.entry._id)
}

const openLocationPickerFromMenu = (): void => {
  showLocationPicker.value = true
  showMoreMenu.value = false
}

const openRawDataFromMenu = (): void => {
  showRawData.value = true
  showMoreMenu.value = false
}
// Not while something is covered: the data has the text and all tags of the entry
const offersRawData = computed(
  () =>
    !isHidden.value && !(props.entry.tags ?? []).some((tag) => pagesStore.isTagHidden(tag)),
)
// Or it would open by itself once everything is uncovered again
watch(offersRawData, (offers) => {
  if (!offers) showRawData.value = false
})

const deleteEntryFromMenu = async (): Promise<void> => {
  showMoreMenu.value = false
  await deleteEntry()
}

const entryEl = useTemplateRef<HTMLElement>('entryEl')
const isEntryVisible = ref(false)
const shouldLoadImages = ref(false)

// Observer for Active Entry (highlighting/navigation)
useIntersectionObserver(
  entryEl,
  ([{ isIntersecting }]) => {
    isEntryVisible.value = isIntersecting
    if (isIntersecting) emit('activate', props.entry._id)
    else emit('deactivate', props.entry._id)
  },
  { threshold: 0.5 },
)

// Observer for Image Loading (eager loading)
const { stop: stopLoadingObserver } = useIntersectionObserver(
  entryEl,
  ([{ isIntersecting }]) => {
    if (isIntersecting) {
      shouldLoadImages.value = true
      stopLoadingObserver()
    }
  },
  { threshold: 0, rootMargin: '200px' },
)

const [isEditingTitle, toggleTitleEditing] = useToggle()
const [isEditingContent, toggleContentEditing] = useToggle()
const isEditing = computed(() => isEditingTitle.value || isEditingContent.value)

// The line at the top takes over the title once that has scrolled away
const titleEl = useTemplateRef<HTMLElement>('title')
const controlsEl = useTemplateRef<HTMLElement>('controls')
const isTitleAway = useTitleAway(
  titleEl,
  controlsEl,
  computed(() => shouldLoadImages.value && !isSelecting.value),
)
// Turns true just before the day's heading is gone, so that one of them is always there
const isStuck = useTitleAway(
  useTemplateRef<HTMLElement>('top'),
  controlsEl,
  computed(() => shouldLoadImages.value && !isSelecting.value),
  20,
)
const isPhone = useMediaQuery('(width < 48rem)')
/**
 * The icons but the one for photos are in the "..." menu. On phones that makes
 * room for day and title, and leaves only what helps while writing.
 */
const fewIcons = computed(
  () => focusMode.value || (isPhone.value && (isEditing.value || (isStuck.value && !props.isDrawer))),
)
/** On phones the title takes the place of the time */
const showTime = computed(
  () => props.isDrawer || !(isPhone.value && isTitleAway.value && shownTitle.value),
)
const shownTitle = computed(() => (isEditing.value ? editedTitle.value : (props.entry.title ?? '')))
const shortDay = computed(() =>
  entryDate(props.entry).toLocaleDateString(clockLocale.value, { weekday: 'short', day: 'numeric', month: 'short' }),
)
/** Opening the menu mustn't close the phone's keyboard, which would move everything */
const keepKeyboard = (event: MouseEvent): void => {
  if (isEditingContent.value) event.preventDefault()
}
const scrollToTitle = (): void => entryEl.value?.scrollIntoView({ block: 'start' })

// Everything but the text steps back while typing, until the mouse moves
const isTyping = ref(false)
const handleTyping = (event: KeyboardEvent): void => {
  const inText = (event.target as HTMLElement).closest('.tiptap, .title-input')
  isTyping.value = !!inText && event.key !== 'Tab' && !event.ctrlKey && !event.metaKey
}
const handleMouseMove = (event: MouseEvent): void => {
  // Browsers also report a move when the page scrolls below a resting mouse
  if (event.movementX || event.movementY) isTyping.value = false
}

// A tap outside the open "..." menu only closes it. Stopping the click (this
// listener runs in the capture phase) keeps it from also starting an edit or
// pressing whatever was under the finger.
onClickOutside(moreMenuRef, (event) => {
  if (!showMoreMenu.value) return
  showMoreMenu.value = false
  event.stopPropagation()
})

// Esc closes the menu too. It doesn't block scrolling or the Back button.
const moreMenuOverlayId = `entry-more-${props.entry._id}`
watch(showMoreMenu, (open) => {
  if (open) {
    overlayStack.register(moreMenuOverlayId, () => (showMoreMenu.value = false), {
      lockScroll: false,
      closeOnBack: false,
    })
  } else {
    overlayStack.unregister(moreMenuOverlayId)
  }
})
onBeforeUnmount(() => overlayStack.unregister(moreMenuOverlayId))

function toggleLocationMap(): void {
  showLocationMap.value = !showLocationMap.value
}

const imageAttachments = computed(() => entryPhotos(props.entry).map(({ name }) => name))

const entryImageObjects = ref<CollageImage[]>([])
const imagesLoaded = ref(false)

watch(imageAttachments, () => {
  imagesLoaded.value = false
})

watch(
  [imageAttachments, shouldLoadImages],
  async ([names, shouldLoad]) => {
    if (!shouldLoad || imagesLoaded.value || !names.length) return

    // The arrangement depends on the shapes of the pictures
    const loadedImages = await Promise.all(
      names.map(async (alt) => {
        const blob = await entriesStore.getEntryImage(props.entry._id, alt)
        if (!blob) return null
        const src = URL.createObjectURL(blob as Blob)
        const { naturalWidth: w, naturalHeight: h } = await loadImage(src)
        return { src, w, h, alt }
      }),
    )
    const validImages = loadedImages.filter((i) => i !== null)
    if (!validImages.length) return

    entryImageObjects.value = validImages
    imagesLoaded.value = true
  },
  { immediate: true },
)

const audioAttachments = computed(() => {
  if (!props.entry._attachments) return []
  return (Object.entries(props.entry._attachments) as [string, MediaAttachment][])
    .filter(([filename, meta]) => isAudioAttachment(filename, meta.content_type))
    .map(([filename]) => filename)
})

/** `url` is null when the file could not be read */
const audioClips = ref<{ name: string; url: string | null }[]>([])
let isUnmounted = false

// Keeps the players of recordings that are still there: a new URL would restart
// one that is playing, and the attachments get a new object on every save.
async function loadAudioClips(): Promise<void> {
  const names = audioAttachments.value
  const loaded = await Promise.all(
    names
      .filter((name) => !audioClips.value.some((clip) => clip.name === name && clip.url))
      .map(async (name) => {
        try {
          const blob = toBlob(await entriesStore.getEntryImage(props.entry._id, name))
          const type = props.entry._attachments?.[name]?.content_type
          return { name, blob: asAudioBlob(blob, name, type) }
        } catch (e) {
          console.error('Failed to load recording', e)
          return { name, blob: null }
        }
      }),
  )
  if (isUnmounted || names.join('\n') !== audioAttachments.value.join('\n')) return
  const clips = names.map((name) => {
    const existing = audioClips.value.find((clip) => clip.name === name && clip.url)
    if (existing) return existing
    const blob = loaded.find((l) => l.name === name)?.blob
    return { name, url: blob ? URL.createObjectURL(blob) : null }
  })
  for (const clip of audioClips.value) {
    if (clip.url && !clips.includes(clip)) URL.revokeObjectURL(clip.url)
  }
  audioClips.value = clips
}
watch(() => audioAttachments.value.join('\n'), loadAudioClips, { immediate: true })
// A file that could not be read may be there after the entry changed, e.g. by sync
watch(
  () => props.entry,
  () => {
    if (audioClips.value.some((clip) => !clip.url)) void loadAudioClips()
  },
)
onBeforeUnmount(() => {
  isUnmounted = true
  for (const clip of audioClips.value) if (clip.url) URL.revokeObjectURL(clip.url)
})

const isUploadingImage = ref(false)

const showRecorder = ref(false)

/** Saves a finished recording. It can't be repeated, so a failure offers another try. */
async function saveRecording(file: File): Promise<void> {
  const entryId = props.entry._id
  for (;;) {
    try {
      await entriesStore.uploadEntryAudio(entryId, file)
      return
    } catch (error) {
      console.error('Failed to save recording:', error)
      const retry = await dialog.open({
        type: 'confirm',
        title: t('entry.recordingNotSavedTitle'),
        message: t('entry.recordingNotSaved'),
        confirmText: t('entry.tryAgain'),
        cancelText: t('entry.discard'),
      })
      if (!retry) return
    }
  }
}

const {
  state: recorderState,
  seconds: recordingTime,
  level: recordingLevel,
  isSilent: isMicrophoneSilent,
  isActive: isRecordingActive,
  open: openMicrophone,
  toggle: toggleRecord,
  stop: stopRecorder,
} = useAudioRecorder({
  save: saveRecording,
  onMicrophoneError: (error) => {
    console.error('Microphone not available:', error)
    showRecorder.value = false
    const denied = error instanceof DOMException && error.name === 'NotAllowedError'
    dialog.alert(t(denied ? 'entry.microphoneDenied' : 'entry.microphoneUnavailable'))
  },
})

// Close the panel once the recording is saved, however it ended
watch(recorderState, (state, previous) => {
  if (state === 'idle' && previous === 'saving') showRecorder.value = false
})

const formattedRecordingTime = computed(() => {
  const m = Math.floor(recordingTime.value / 60)
    .toString()
    .padStart(2, '0')
  const s = (recordingTime.value % 60).toString().padStart(2, '0')
  return `${m}:${s}`
})

const recorderLabelKey = computed(() => {
  if (recorderState.value === 'recording') return 'entry.pauseRecording'
  if (recorderState.value === 'paused') return 'entry.resumeRecording'
  return 'common.recordAudio'
})

const openRecorder = async (): Promise<void> => {
  showRecorder.value = true
  await openMicrophone()
}

async function stopRecording(): Promise<void> {
  const wasRecording = isRecordingActive.value
  await stopRecorder()
  if (!wasRecording) showRecorder.value = false
}

/**
 * Some browsers record WebM without its length, which leaves the player
 * without a usable seek bar. Jumping past the end makes it work out the length.
 */
function fixMissingDuration(event: Event): void {
  const audio = event.target as HTMLAudioElement
  if (audio.duration !== Infinity) return
  audio.addEventListener('durationchange', () => (audio.currentTime = 0), { once: true })
  audio.currentTime = Number.MAX_SAFE_INTEGER
}

function formatAudioLabel(name: string): string {
  const recordingMatch = /^recording-(\d+)\./.exec(name)
  if (recordingMatch) {
    const ts = Number(recordingMatch[1])
    if (Number.isFinite(ts)) {
      return new Date(ts).toLocaleString(clockLocale.value)
    }
  }

  return name
}

const displayedImageObjects = computed(() => {
  // The loaded pictures lag behind the entry: leave out those deleted since
  const images: CollageImage[] = entryImageObjects.value
    .filter(({ alt }) => alt !== undefined && imageAttachments.value.includes(alt))
    .map((image) => ({ ...image, main: image.alt === props.entry.photoView?.main }))
  if (isUploadingImage.value) {
    return [
      ...images,
      {
        src: '',
        alt: 'uploading',
        w: 1,
        h: 1,
        placeholder: true,
      } as CollageImage,
    ]
  }
  return images
})

// Format the date for display
const formattedDate = computed(() => {
  if (props.entry.timestamp === undefined) return ''
  const date = entryDate(props.entry)
  return date.toLocaleDateString(clockLocale.value, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    ...(!props.entry.timeUnknown && { hour: 'numeric', minute: 'numeric' }),
  })
})

const locationDisplay = computed(() => locationLabel(props.entry.location))

const titleInput = useTemplateRef<HTMLTextAreaElement>('title-input')
const contentWrapper = useTemplateRef<HTMLElement>('content-wrapper')
const showDatePicker = ref(false)
const fileInput = useTemplateRef<HTMLInputElement>('file-input')

const placeholderTitle = computed(() => {
  const placeholders = tm('entry.placeholders') as string[]
  return placeholders[Math.floor(Math.random() * placeholders.length)]
})

// Control how much content is displayed
type DisplayState = 'collapsed' | 'full'
const displayState = ref<DisplayState>('full')

const totalLines = computed(() => {
  const text = props.entry.content?.replace(/<[^>]*>/g, '').replace(/\r?\n/g, '') || ''
  return Math.ceil(text.length / 70)
})

const showToggle = computed(() => !props.forceExpanded && totalLines.value > 20)

const linesToShow = computed(() => {
  if (displayState.value === 'collapsed' && showToggle.value) return 10
  return totalLines.value
})

// Synced entries can come from an untrusted server, so sanitize on render.
const safeContent = computed(() => sanitizeEntryHtml(props.entry.content))

const clampStyle = computed<CSSProperties>(() => {
  if (props.forceExpanded || displayState.value === 'full' || !showToggle.value) return {}
  return {
    display: '-webkit-box',
    WebkitLineClamp: String(linesToShow.value),
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  }
})

const toggleLabel = computed(() =>
  displayState.value === 'full' ? t('entry.showLess') : t('entry.showMore'),
)

function toggleContentDisplay(): void {
  if (!showToggle.value) return
  displayState.value = displayState.value === 'collapsed' ? 'full' : 'collapsed'
}

watch(
  () => props.entry.content,
  () => {
    displayState.value = showToggle.value ? 'collapsed' : 'full'
  },
  { immediate: true },
)

// Start editing the entry
const startEditing = (): void => {
  editedEntry.value = { ...props.entry }
}

// Tags added while writing. They are saved, or dropped, together with the text.
const pendingTags = ref<string[]>([])
const allTags = computed(() => [...(props.entry.tags ?? []), ...pendingTags.value])
/** Without the tags of locked collections */
const savedTags = computed(() =>
  (props.entry.tags ?? []).filter((tag) => !pagesStore.isTagHidden(tag)),
)

const addPendingTag = (tag: string): boolean => {
  if (findTag(tag, allTags.value)) return false
  pendingTags.value.push(tag)
  return true
}

const removePendingTag = (tag: string): void => {
  declinedTags.value.push(tag)
  pendingTags.value = pendingTags.value.filter((t) => t !== tag)
}

const removeTag = async (tag: string): Promise<void> => {
  try {
    await entriesStore.updateEntry(props.entry._id, {
      tags: (props.entry.tags ?? []).filter((t) => t !== tag),
    })
  } catch (error) {
    console.error('Failed to remove a tag:', error)
    dialog.alert(t('entry.failedToSave'))
  }
}

const { tagDialog, openTagDialog } = useTagDialog()
const showTagged = useShowTagged()

/** The saved tags with the added ones. */
const tagsToSave = (added: string[]): string[] => {
  const tags = props.entry.tags ?? []
  return [...tags, ...added.filter((tag) => !findTag(tag, tags))]
}

// Tags mentioned by what was just written are offered while editing and right
// after saving. A mention that was there before the edit was offered then, so
// one that was left alone or removed doesn't come back.
const offersTags = ref(false)
const writtenText = ref('')
const textBeforeEdit = ref('')
const declinedTags = ref<string[]>([])
const mentionText = computed(
  () =>
    `${isEditing.value ? editedTitle.value : (props.entry.title ?? '')}\n${writtenText.value}`,
)

const addSuggestedTag = async (tag: string): Promise<void> => {
  if (isEditingContent.value) addPendingTag(tag)
  else await saveChanges({ tags: tagsToSave([tag]) })
}

watch(isEditingContent, (editing) => {
  if (!editing) pendingTags.value = []
})

watch(isEditing, (editing) => {
  if (!editing) return
  writtenText.value = htmlToSearchText(props.entry.content)
  textBeforeEdit.value = `${props.entry.title ?? ''}\n${writtenText.value}`
  declinedTags.value = []
  offersTags.value = true
})

watch(
  () => props.entry.tags,
  (tags = [], previous = []) => {
    declinedTags.value.push(...previous.filter((tag) => !tags.includes(tag)))
  },
)

// Unsaved edits survive a lock or reload: the drafts store keeps them on this
// device and hands them back afterwards.
const drafts = useDraftsStore()
const editorRef = useTemplateRef<InstanceType<typeof EntryEditor>>('editor')
// True while editing a restored draft, which counts as changed even before
// the user types, so a second lock keeps it too.
const editingRestoredDraft = ref(false)

// Shown while a restored draft is open. `outdated`: the entry was changed
// elsewhere since, and saving would replace that.
const restoredNote = ref<{ date: string; outdated: boolean } | null>(null)
// The entry's saved text when the text edit began
let contentBase = ''

const currentDraft = (): Omit<EntryDraft, 'savedAt'> | null => {
  const draft: Omit<EntryDraft, 'savedAt'> = { entryId: props.entry._id }
  if (isEditing.value && (editedEntry.value.title ?? '') !== (props.entry.title ?? '')) {
    draft.title = editedEntry.value.title ?? ''
  }
  if (isEditingContent.value) {
    const editor = editorRef.value?.getDraft?.()
    if (editor && (editor.dirty || editingRestoredDraft.value)) {
      draft.content = editor.html
      draft.contentJSON = editor.json
      draft.base = contentBase
    }
    if (pendingTags.value.length) draft.tags = [...pendingTags.value]
  }
  return draft.title !== undefined || draft.content !== undefined || draft.tags ? draft : null
}

/** Whether there is text that is neither saved nor being saved. */
const hasUnsavedText = (): boolean => {
  const draft = currentDraft()
  if (!draft) return false
  return draft.content !== undefined || !!draft.tags || draft.title !== savingTitle.value
}

watch(
  isEditing,
  (editing, _, onCleanup) => {
    if (!editing) {
      editingRestoredDraft.value = false
      restoredNote.value = null
      return
    }
    const unregisterDraft = drafts.register(props.entry._id, currentDraft)
    // Only one entry is edited at a time; others ask this one to close first
    editSession.start({
      entryId: props.entry._id,
      isDirty: hasUnsavedText,
      focus: backToWriting,
      name: () => entryName.value,
      close: () => {
        toggleTitleEditing(false)
        toggleContentEditing(false)
        offersTags.value = false
        startEditing()
        void removeIfUnused()
      },
    })
    onCleanup(() => {
      unregisterDraft()
      editSession.end(props.entry._id)
    })
  },
  { immediate: true },
)

const applyRestoredDraft = (): void => {
  if (isHidden.value) return
  if (isEditing.value) return
  const draft = drafts.take(props.entry._id)
  if (!draft) return
  // The app may have closed right after the text was saved
  if (draft.title === (props.entry.title ?? '')) delete draft.title
  if (draft.content === (props.entry.content ?? '')) delete draft.content
  draft.tags = draft.tags?.filter((tag) => !findTag(tag, props.entry.tags ?? []))
  if (draft.title === undefined && draft.content === undefined && !draft.tags?.length) {
    void drafts.autosave()
    return
  }
  startEditing()
  editingRestoredDraft.value = true
  clickedAt.value = null
  contentBase = draft.base ?? props.entry.content ?? ''
  restoredNote.value = {
    date: new Date(draft.savedAt).toLocaleString(clockLocale.value, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
    outdated: draft.content !== undefined && contentBase !== (props.entry.content ?? ''),
  }
  if (draft.title !== undefined) {
    editedEntry.value.title = draft.title
    toggleTitleEditing(true)
  }
  if (draft.content !== undefined) {
    editedEntry.value.content = draft.content
    editedEntry.value.contentJSON = draft.contentJSON
    toggleContentEditing(true)
  }
  if (draft.tags?.length) {
    pendingTags.value = draft.tags
    toggleContentEditing(true)
  }
}

// Tags that have a page link to it
watch(
  () => !!props.entry.tags?.length,
  (tagged) => {
    if (tagged) pagesStore.preload()
  },
  { immediate: true },
)

// After mount, so the desktop editor controls can teleport into this entry
onMounted(applyRestoredDraft)
watch([() => drafts.restored[props.entry._id], isHidden], applyRestoredDraft)

const contentEl = useTemplateRef<HTMLElement>('content')
// Where the click that opened the editor hit the text
const clickedAt = shallowRef<ClickedCaret | null>(null)

/**
 * Opens the text editor, after closing any other entry's editor. The cursor
 * goes where the text was clicked, or to its end without a click.
 */
const beginContentEdit = async (event?: MouseEvent): Promise<void> => {
  // Read it first: closing the other editor can move this entry
  const clicked = event ? clickedCaret(event, contentEl.value) : null
  if (!(await editSession.leave(props.entry._id))) return
  if (isEditingContent.value) return
  if (isEditingTitle.value) {
    // The header may hold text that isn't saved yet: only load the content
    editedEntry.value.content = props.entry.content
    editedEntry.value.contentJSON = props.entry.contentJSON
  } else {
    startEditing()
  }
  clickedAt.value = clicked
  contentBase = props.entry.content ?? ''
  await keepTextInPlace(() => toggleContentEditing(true))
}

/**
 * An entry without a title gets a field for it above the text while it is being
 * edited. Scrolls by as much as that moves the text.
 */
const keepTextInPlace = async (change: () => void): Promise<void> => {
  const textTop = () => entryEl.value?.querySelector('.entry-body')?.getBoundingClientRect().top
  const before = textTop()
  change()
  if (!props.entry.content || before === undefined) return
  await nextTick()
  const moved = (textTop() ?? before) - before
  if (!moved) return
  const panel = props.isDrawer && entryEl.value?.closest('.overflow-y-auto')
  ;(panel || window).scrollBy({ top: moved, behavior: 'instant' })
}

/** An entry that was only just started and has nothing in it goes again. */
const removeIfUnused = async (): Promise<void> => {
  const { _id: id, title, content, tags, location, favorite, milestone, restricted } = props.entry
  if (!startedEntries.has(id)) return
  const busy =
    isUploadingImage.value || showImmichPicker.value || showRecorder.value || savingTitle.value
  const used =
    title || content || tags?.length || location || favorite || milestone || restricted ||
    Object.keys(props.entry._attachments ?? {}).length
  if (busy || used) return
  startedEntries.delete(id)
  try {
    await entriesStore.deleteEntry(id)
  } catch (error) {
    console.error('Failed to remove an empty entry:', error)
  }
}

/** Leaves the text editor without saving; asks first if the text changed. */
const cancelContentEdit = async (): Promise<void> => {
  if (hasUnsavedText() && !(await confirmDiscard(entryName.value))) {
    backToWriting()
    return
  }
  await keepTextInPlace(() => {
    toggleTitleEditing(false)
    toggleContentEditing(false)
    offersTags.value = false
  })
  await removeIfUnused()
}

const startEditingDate = async () => {
  if (!(await editSession.leave(props.entry._id))) return
  showDatePicker.value = true
}

// The header saves by itself when it loses focus. `savingTitle` is the value
// on its way to the database.
const savingTitle = ref<string>()

const editedTitle = computed({
  get: () => editedEntry.value.title ?? '',
  // A header is a single line, even when pasted text isn't
  set: (value: string) => (editedEntry.value.title = value.replace(/\s*\n\s*/g, ' ')),
})

const isTitleFocused = (): boolean =>
  !!titleInput.value && document.activeElement === titleInput.value

// Also when it was saved, so no draft of it stays behind
watch(
  [editedTitle, () => props.entry.title, pendingTags],
  () => {
    if (isEditing.value) drafts.touch()
  },
  { deep: true },
)

// Follow header changes from elsewhere (sync), unless it was edited here
watch(
  () => props.entry.title,
  (title, previous) => {
    if (savingTitle.value !== undefined) return // our own save coming back
    if (editedTitle.value === (previous ?? '')) editedEntry.value.title = title
  },
)

const startEditingTitle = async () => {
  if (isEditing.value) {
    // Already a text field; this click may have landed just beside it
    if (!isTitleFocused()) titleInput.value?.focus()
    return
  }
  if (!(await editSession.leave(props.entry._id))) return
  startEditing()
  toggleTitleEditing(true)
  await nextTick()
  titleInput.value?.focus()
  titleInput.value?.setSelectionRange(editedTitle.value.length, editedTitle.value.length)
}

/** Turns the header back into plain text, unless it's in use or not saved. */
const closeIdleTitle = (): void => {
  if (isTitleFocused() || hasUnsavedText()) return
  toggleTitleEditing(false)
}

const handleTitleBlur = async (event: FocusEvent): Promise<void> => {
  const saved = await saveTitle()
  // Pressing the mouse on the text blurs the header before the click opens the
  // editor. Closing the header now could move the text away from the pointer.
  if (saved && event.relatedTarget !== contentWrapper.value) closeIdleTitle()
}

/** Enter in the header moves on to the text; leaving the header saves it. */
const handleTitleEnter = async (event: KeyboardEvent): Promise<void> => {
  if (event.isComposing) return
  event.preventDefault()
  if (isEditingContent.value) editorRef.value?.focus()
  else await beginContentEdit()
}

/** Arrow down moves on to the text from the last line of the header. */
const handleTitleDown = (event: KeyboardEvent): void => {
  const field = titleInput.value
  if (!field || !isEditingContent.value) return
  const oneLine = field.scrollHeight < parseFloat(getComputedStyle(field).lineHeight) * 1.5
  if (!oneLine && field.selectionEnd < field.value.length) return
  event.preventDefault()
  editorRef.value?.focus()
}

/** What to call this entry while it is out of sight: its title, or its day. */
const entryName = computed(() => editedTitle.value.trim() || shortDay.value)

/** Back to the cursor, wherever the timeline was scrolled to. */
const backToWriting = (): void => {
  if (isEditingContent.value) {
    editorRef.value?.returnToCaret()
    return
  }
  titleInput.value?.focus({ preventScroll: true })
  scrollToTitle()
}

/** From the first line of the text up into the header. */
const goToTitle = (): void => {
  const field = titleInput.value
  if (!field) return
  field.focus({ preventScroll: true })
  field.setSelectionRange(field.value.length, field.value.length)
  if (isTitleAway.value) scrollToTitle()
}

/** Esc in the header puts back the saved one. */
const cancelTitleEdit = (): void => {
  editedEntry.value.title = savingTitle.value ?? props.entry.title
  if (isEditingContent.value) editorRef.value?.focus()
  else toggleTitleEditing(false)
}

const handleDone = async (): Promise<void> => {
  const changes: Partial<Entry> = { content: editedEntry.value.content }
  if (editedEntry.value.contentJSON) changes.contentJSON = editedEntry.value.contentJSON
  if (editedTitle.value !== (props.entry.title ?? '')) changes.title = editedTitle.value
  if (pendingTags.value.length) changes.tags = tagsToSave(pendingTags.value)
  if (!(await saveChanges(changes))) return
  startedEntries.delete(props.entry._id)
  writtenText.value = htmlToSearchText(changes.content)
  await keepTextInPlace(() => {
    toggleTitleEditing(false)
    toggleContentEditing(false)
  })
  await nextTick()
  displayState.value = 'full'
}

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message) {
    return error.message
  }
  if (typeof error === 'object' && error !== null) {
    if ('reason' in error && typeof (error as { reason?: unknown }).reason === 'string') {
      return (error as { reason: string }).reason
    }
    if ('message' in error && typeof (error as { message?: unknown }).message === 'string') {
      return (error as { message: string }).message
    }
  }
  return String(error)
}

// Saves only the given fields. The rest of `editedEntry` can be older than the
// stored entry, so writing it too would undo other changes.
const saveChanges = async (changes: Partial<Entry>): Promise<boolean> => {
  try {
    await entriesStore.updateEntry(props.entry._id, changes)
    return true
  } catch (error) {
    console.error('Failed to save entry:', error)
    dialog.alert(`${t('entry.failedToSave')}: ${getErrorMessage(error)}`)
    return false
  }
}

// Another day of the timeline gets a new component for the entry, which goes on
// with the text that isn't saved yet.
let movesDay = false
onBeforeUnmount(() => {
  const draft = movesDay && currentDraft()
  if (draft) drafts.handOver(draft)
})

const saveDate = async (picked: number, timeUnknown: boolean): Promise<void> => {
  const id = props.entry._id
  const inTimeline = !!entryEl.value?.closest('.timeline')
  movesDay = localDateKey(picked) !== localDateKey(entryTime(props.entry))
  showDatePicker.value = false
  if (!(await saveChanges({ ...movedTo(props.entry, picked), timeUnknown }))) {
    movesDay = false
    return
  }
  // Stay with an entry that went to another day
  await nextTick()
  if (movesDay && inTimeline && !props.isDrawer) scrollToEntry(id)
  movesDay = false
}

const saveTitle = async (): Promise<boolean> => {
  const title = editedTitle.value
  if (title === (savingTitle.value ?? props.entry.title ?? '')) return true
  savingTitle.value = title
  const saved = await saveChanges({ title })
  await nextTick() // the saved header reaches `props.entry` with the next render
  // A later edit may already be on its way
  if (savingTitle.value === title) savingTitle.value = undefined
  return saved
}

const updateLocation = async (location: EntryLocation | null) => {
  showLocationPicker.value = false
  await entriesStore.updateEntry(props.entry._id, { location: location || undefined })
  showLocationMap.value = !!location
}

// Delete the entry
const deleteEntry = async (): Promise<void> => {
  const confirmed = await dialog.confirmDialog(t('entry.confirmDelete'), t('entry.deleteTitle'))
  if (confirmed) {
    try {
      await entriesStore.deleteEntry(props.entry._id)
    } catch (error) {
      console.error('Failed to delete entry:', error)
      dialog.alert(t('entry.failedToDelete'))
    }
  }
}

const toggleFavorite = async (): Promise<void> => {
  await entriesStore.toggleFavorite(props.entry._id)
}

const processAndUploadImage = async (file: File, entryId: string): Promise<void> => {
  isUploadingImage.value = true
  try {
    const details = await askForPhotoDetails(file)
    if (details) await entriesStore.updateEntry(entryId, details)
    await entriesStore.uploadEntryImage(entryId, file)
  } catch (error) {
    console.error('Failed to add picture:', error)
    dialog.alert(t(pictureErrorKey(error)))
  } finally {
    isUploadingImage.value = false
  }
}

const handleFileInput = async (event: Event): Promise<void> => {
  const target = event.target as HTMLInputElement
  const id = target.dataset.entryId
  const file = target!.files?.[0]
  if (file && id) {
    if (isAudioAttachment(file.name, file.type)) {
      await entriesStore.uploadEntryAudio(id, file)
    } else {
      await processAndUploadImage(file, id)
    }
  }
  // So that choosing the same file again counts as a change
  target.value = ''
}

const handleAudioFileInput = async (event: Event): Promise<void> => {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (file && isAudioAttachment(file.name, file.type)) {
    await entriesStore.uploadEntryAudio(props.entry._id, file)
  } else if (file) {
    dialog.alert(t('entry.notAudio'))
  }
  target.value = ''
}

const handleImagePaste = async (event: ClipboardEvent): Promise<void> => {
  const items = event.clipboardData?.items
  if (!items || !props.entry._id || event.type !== 'paste') return
  for (const item of items) {
    if (item.kind === 'file') {
      const file = item.getAsFile()
      if (file) {
        await processAndUploadImage(file, props.entry._id)
      }
    }
  }
}
</script>

<style scoped>
@reference "../assets/main.css";

.entry-container {
  @apply relative transition-colors;
  scroll-margin-top: calc(var(--sticky-top, 0px) + env(safe-area-inset-top));
  --controls-height: 3rem;
}

.timeline-marker {
  @apply absolute -left-2.5 top-20 h-[calc(100%-40px)] w-0.25 from-neutral-500 border-none bg-gradient-to-b dark:to-neutral-700/50 to-neutral-300/50;
  @apply border-t-1 border-b-1 border-solid dark:border-white border-black;
  @apply opacity-50;
}

.timeline-marker.restricted-entry {
  @apply from-red-600;
}

.timeline-marker.locked-entry {
  @apply from-yellow-600;
}

.entry-title {
  /* Scrolls away with the text. The line above then shows it, see .title-line. */
  @apply py-4 w-full;
}

.is-drawer .entry-title {
  @apply px-0 pt-0 pb-4 mt-2;
}

.entry-container:not(:first-child) {
  @apply mt-10;
}

.entry-controls {
  top: calc(var(--sticky-top, 0px) + env(safe-area-inset-top, 0px));
  min-height: var(--controls-height);
  /* As wide as the pictures, which would show beside it */
  margin-inline: calc(-1 * var(--entry-bleed, 0px));
  padding-inline: var(--entry-bleed, 0px);
  @apply sticky py-3 z-30 flex gap-x-3 pointer-coarse:gap-x-0 items-center;
  background: var(--color-background-mute);
}

/* Text and pictures fade out below the line instead of ending at a hard edge */
.title-away .entry-controls::after {
  content: '';
  height: 1.25rem;
  background: linear-gradient(var(--color-background-mute), transparent);
  @apply absolute inset-x-0 top-full pointer-events-none;
}

.title-line {
  @apply min-w-0 flex-1 truncate text-left cursor-pointer;
}

/* No room beside the full date: a line of its own, over the text, as making
   the row taller would move what is being read */
.is-drawer .title-line {
  @apply absolute left-0 w-full top-full z-1 h-9 pb-2;
  background: linear-gradient(var(--color-white) 75%, transparent);
}
.dark .is-drawer .title-line {
  background: linear-gradient(var(--color-gray-900) 75%, transparent);
}

/* In the drawer the controls row sticks to the top of the panel. It needs an
   opaque background, or the map, images and text scroll through it. Its right
   padding keeps the sync icon clear of the panel's close button. */
.is-drawer .entry-controls {
  @apply sticky top-0 pt-4 pr-14 z-40 bg-white dark:bg-gray-900 transition-colors flex-wrap gap-y-1;
}

/* On a phone the full date gets a line of its own, beside the close button. */
@media (width < 48rem) {
  .is-drawer .entry-controls {
    @apply pr-0;
  }
  .is-drawer .entry-date {
    @apply w-full min-h-9 pr-14 mr-0;
  }
}

.entry-controls > * {
  @apply opacity-10 transition-opacity;
}

.entry-content-editing .entry-controls > *,
.title-away .entry-controls > .title-line {
  @apply opacity-100;
}
.title-away .entry-controls > .entry-date {
  @apply opacity-60;
}

/* While typing: only the text, and the title that was scrolled away */
.entry-container .entry-controls > *,
.entry-container :deep(.editor-actions > *) {
  @apply transition-opacity duration-300;
}
@media (hover: hover) {
  .entry-container.is-typing .entry-controls:not(.menu-open) > .main-controls:not(:focus-within),
  .entry-container.is-typing :deep(.editor-actions > *:not(:focus-within)) {
    @apply opacity-0;
  }
}

.sync-status-indicator {
  @apply opacity-100;
}

.entry-container:hover .entry-controls > * {
  @apply opacity-80;
}

.entry-container:hover .entry-controls .sync-status-indicator,
.entry-container:hover .entry-controls > .title-line {
  @apply opacity-100;
}

/* The more-options menu sits inside the dimmed controls, so it would inherit
   their opacity and the entry title would show through it. Keep the controls
   fully opaque while the menu is open. */
.entry-container .entry-controls.menu-open {
  /* Above the controls of the next entry, which would cover the menu */
  @apply z-31;
}

.entry-container .entry-controls.menu-open > * {
  @apply opacity-100;
}

.milestone-flag {
  @apply inline-block align-baseline mr-1 text-blue-700 dark:text-blue-300;
}

.locked-mark {
  @apply inline-block align-baseline mr-1 text-red-600 dark:text-red-400;
}

/* Touch screens have no hover to reveal the controls, so keep them fully
   visible instead of dimmed. */
@media (hover: none) {
  .entry-controls > * {
    @apply opacity-100;
  }
}

/* Touch screens: the controls row holds 44px tap targets, so drop its vertical
   padding. */
@media (pointer: coarse) {
  .entry-container {
    --controls-height: 2.75rem;
  }
  .entry-controls {
    @apply py-0;
  }
}

.entry-title,
.entry-content,
.entry-body :deep(.tiptap),
.title-line {
  font-family: var(--font-entry, var(--font-diary));
}

.entry-body {
  font-size: var(--text-size);
  line-height: 1.65;
}

/* Said twice, as main.css takes the gaps out of every text */
.entry-body :is(.entry-content, :deep(.tiptap)) :deep(p + p) {
  margin-top: 0.5em;
}

/* Wider than the text, and without a frame */
.entry-pictures {
  margin-inline: calc(-1 * var(--entry-bleed, 0px));
}
.entry-pictures :deep(img) {
  @apply border-0 drop-shadow-none;
}

/* A picture fades while it leaves at the top, so it never ends in a hard edge */
@keyframes leave {
  to {
    opacity: 0;
  }
}
@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) {
    .entry-container:not(.is-selecting) .entry-pictures {
      animation: leave linear both;
      animation-timeline: view(block calc(var(--sticky-top, 0px) + var(--controls-height)) 0px);
      animation-range: exit 25% exit 85%;
    }
  }
}

/* Shortened while entries are being selected: nothing to scroll in it, so
   nothing sticks, which would cover the first lines. Last, to win over the above. */
.is-selecting .entry-controls,
.is-selecting .entry-title {
  @apply static py-1;
  background: transparent;
}
.is-selecting .entry-controls > * {
  @apply opacity-80;
}

/* Looks exactly like the h2 it replaces (the `prose-lg` heading, in the regular
   weight base.css gives headings) and grows with a long header. */
.title-input {
  @apply m-0 p-0 text-3xl font-normal;
  color: var(--tw-prose-headings);
  line-height: calc(4 / 3);
  field-sizing: content;
}
.title-input::placeholder {
  color: inherit;
  @apply opacity-25;
}
</style>
