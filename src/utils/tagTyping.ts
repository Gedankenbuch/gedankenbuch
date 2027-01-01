import { Extension, InputRule, type Editor } from '@tiptap/core'
import { PluginKey } from '@tiptap/pm/state'
import { VueRenderer } from '@tiptap/vue-3'
import Suggestion from '@tiptap/suggestion'
import { suggestionPlacement } from './suggestionPlacement'
import TagSuggestions from '@/components/TagSuggestions.vue'
import { isInCode, textBefore } from './emojiTyping'
import {
  canCreateFromHashtag,
  finishedHashtag,
  matchTags,
  openHashtag,
  otherName,
  tagCalled,
  wordingOf,
  type KnownTag,
} from './tags'

/** A row of the list: an existing tag, or a new one to create. */
export interface TagOption {
  name: string
  kind?: string
  /** The name of its collection, if it is another one */
  called?: string
  isNew?: boolean
}

export interface TagTypingOptions {
  tags: () => KnownTag[]
  /** Tags the entry; false if it had the tag already */
  onTag: (name: string) => boolean
  /** Takes a tag back that was just added */
  onUntag: (name: string) => void
}

interface TagTypingStorage {
  /** The tag added by the last keystroke, which Backspace takes back */
  justAdded: string | null
  /** Where a "#" is whose list was closed with Esc: that one stays text */
  dismissedAt: number | null
}

const TAGGED = 'tagTyping'
const MAX_ROWS = 8

function optionsFor(query: string, tags: KnownTag[]): TagOption[] {
  const rows: TagOption[] = matchTags(query, tags, MAX_ROWS).map((name) => {
    const tag = tags.find((tag) => tag.name === name)
    return { name, kind: tag?.kind, called: tag && otherName(tag) }
  })
  if (canCreateFromHashtag(query) && tagCalled(query, tags) === undefined) rows.push({ name: query, isNew: true })
  return rows
}

/** Completes a hashtag right before the caret, for when no character follows it. */
export function finishTagBeforeCaret(editor: Editor): void {
  const extension = editor.extensionManager.extensions.find((e) => e.name === TagTyping.name)
  if (!extension) return
  const { state, view } = editor
  const { $from, empty } = state.selection
  if (!empty || view.composing || isInCode($from)) return
  const text = textBefore($from)
  const done = finishedHashtag(text, (extension.options as TagTypingOptions).tags(), true)
  if (!done) return
  const from = $from.pos - (text.length - done.index)
  if ((extension.storage as TagTypingStorage).dismissedAt === from) return
  view.dispatch(
    state.tr.insertText(done.text ?? done.tag, from, from + done.length).setMeta(TAGGED, done.tag),
  )
}

/**
 * Tags while typing: "#" opens a list of tags, and "#anna" followed by a space
 * or punctuation tags the entry too. The "#" goes and the word stays, so the
 * text reads as if it had never been there.
 */
export const TagTyping = Extension.create<TagTypingOptions, TagTypingStorage>({
  name: 'tagTyping',
  // Before StarterKit, so Enter and Tab pick from the list while it is open
  priority: 900,

  addOptions() {
    return { tags: () => [], onTag: () => false, onUntag: () => {} }
  },

  addStorage() {
    return { justAdded: null, dismissedAt: null }
  },

  onTransaction({ transaction }) {
    const { storage } = this
    if (transaction.docChanged && storage.dismissedAt !== null) {
      storage.dismissedAt = transaction.mapping.map(storage.dismissedAt)
    }
    const tag = transaction.getMeta(TAGGED) as string | undefined
    if (tag !== undefined) {
      const added = this.options.onTag(tag)
      storage.justAdded = added && transaction.getMeta('inputRule') ? tag : null
    } else if (transaction.docChanged || transaction.selectionSet) {
      storage.justAdded = null
    }
  },

  addInputRules() {
    return [
      new InputRule({
        find: (text) => {
          const done = finishedHashtag(text, this.options.tags())
          return done && { index: done.index, text: text.slice(done.index), data: { ...done } }
        },
        handler: ({ state, range, match }) => {
          if (range.from === this.storage.dismissedAt) return null
          const { tag, length, text = tag } = match.data!
          state.tr.insertText(text, range.from, range.from + length).setMeta(TAGGED, tag)
        },
      }),
    ]
  },

  addKeyboardShortcuts() {
    return {
      'Shift-Enter': () => {
        finishTagBeforeCaret(this.editor)
        return false
      },
      Backspace: () => {
        const tag = this.storage.justAdded
        if (tag === null || !this.editor.commands.undoInputRule()) return false
        this.options.onUntag(tag)
        return true
      },
    }
  },

  addProseMirrorPlugins() {
    const { tags } = this.options
    const { storage } = this
    return [
      Suggestion<TagOption, TagOption>({
        pluginKey: new PluginKey('tagSuggestion'),
        editor: this.editor,
        char: '#',
        floatingUi: suggestionPlacement,
        findSuggestionMatch: ({ $position }) => {
          const query = openHashtag(textBefore($position), tags())
          if (query === null) return null
          return {
            range: { from: $position.pos - query.length - 1, to: $position.pos },
            query,
            text: '#' + query,
          }
        },
        allow: ({ state }) => !isInCode(state.selection.$from),
        // Nothing to offer: stay closed, so Enter and Esc keep their usual meaning
        shouldShow: ({ query }) => optionsFor(query, tags()).length > 0,
        items: ({ query }) => optionsFor(query, tags()),
        command: ({ editor, range, props }) => {
          const tag = tags().find((tag) => tag.name === props.name)
          editor.view.dispatch(
            editor.state.tr
              .insertText(tag ? wordingOf(tag) : props.name, range.from, range.to)
              .setMeta(TAGGED, props.name),
          )
          editor.view.focus()
        },
        render: () => {
          let list: VueRenderer | null = null
          let unmount: (() => void) | null = null
          return {
            onStart: (props) => {
              storage.dismissedAt = null
              list = new VueRenderer(TagSuggestions, {
                editor: props.editor,
                props: { items: props.items, select: props.command },
              })
              if (list.element) unmount = props.mount(list.element as HTMLElement)
            },
            onUpdate: (props) => {
              // While searching, keep showing the previous tags
              if (props.loading) return
              list?.updateProps({ items: props.items, select: props.command })
            },
            onKeyDown: ({ event, range }) => {
              if (event.key === 'Escape') storage.dismissedAt = range.from
              return list?.ref?.onKeyDown(event) ?? false
            },
            onExit: () => {
              unmount?.()
              list?.destroy()
              unmount = null
              list = null
            },
          }
        },
      }),
    ]
  },
})
