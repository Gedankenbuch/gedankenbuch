import { Extension, InputRule, type Editor } from '@tiptap/core'
import { PluginKey } from '@tiptap/pm/state'
import type { ResolvedPos } from '@tiptap/pm/model'
import { VueRenderer } from '@tiptap/vue-3'
import Suggestion from '@tiptap/suggestion'
import { suggestionPlacement } from './suggestionPlacement'
import EmojiSuggestions from '@/components/EmojiSuggestions.vue'
import { emojiForCode, emojiForSmiley, loadEmojis, searchEmojis, type Emoji } from './emoji'

// A code only starts after something other than a letter, digit or colon, so
// times (10:30), ratios and German forms such as "Freund:innen" are left alone.
const CODE = /(?<![\p{L}\p{N}:]):([a-z0-9_+-]+):$/iu
const OPEN_CODE = /(?<![\p{L}\p{N}:]):([\p{L}\p{N}_+-]{2,})$/u
// A smiley stands on its own: at the start or after a space
const LAST_WORD = /(?<!\S)\S{2,4}$/

/** The text before a position, with one character per document position. */
export function textBefore($pos: ResolvedPos): string {
  return $pos.parent.textBetween(0, $pos.parentOffset, undefined, '\n')
}

export function isInCode($pos: ResolvedPos): boolean {
  return !!$pos.parent.type.spec.code || $pos.marks().some((mark) => mark.type.spec.code)
}

/** Turns a smiley right before the caret into its emoji. */
export function convertSmileyBeforeCaret(editor: Editor): void {
  const { state, view } = editor
  const { $from, empty } = state.selection
  if (!empty || view.composing || isInCode($from)) return
  const smiley = LAST_WORD.exec(textBefore($from))?.[0]
  const emoji = smiley && emojiForSmiley(smiley)
  if (emoji) view.dispatch(state.tr.insertText(emoji, $from.pos - smiley.length, $from.pos))
}

/**
 * Emojis while typing: `:smile:`, smileys such as `:-)`, and a list to pick
 * from after a colon and two letters. They are inserted as plain characters,
 * so search, sync and export treat them like any other text.
 */
export const EmojiTyping = Extension.create({
  name: 'emojiTyping',
  // Before StarterKit, so Enter and Tab pick from the list while it is open
  priority: 900,

  onCreate() {
    void loadEmojis()
  },

  addInputRules() {
    return [
      new InputRule({
        find: (text) => {
          const match = CODE.exec(text)
          const emoji = match && emojiForCode(match[1])
          return emoji ? { index: match.index, text: match[0], data: { emoji } } : null
        },
        handler: ({ state, range, match }) => {
          state.tr.insertText(match.data?.emoji, range.from, range.to)
        },
      }),
      // Smileys wait for the space after them, so that ":D" doesn't get in the
      // way of ":Danke"
      new InputRule({
        find: (text) => {
          if (!/[^\S\n]$/.test(text)) return null
          const smiley = LAST_WORD.exec(text.slice(0, -1))?.[0]
          const emoji = smiley && emojiForSmiley(smiley)
          if (!emoji) return null
          return {
            index: text.length - smiley.length - 1,
            text: text.slice(-smiley.length - 1),
            data: { emoji },
          }
        },
        handler: ({ state, range, match }) => {
          state.tr.insertText(match.data?.emoji, range.from, range.to - 1)
        },
      }),
    ]
  },

  addKeyboardShortcuts() {
    const convertThenContinue = (): boolean => {
      convertSmileyBeforeCaret(this.editor)
      return false
    }
    return { Enter: convertThenContinue, 'Shift-Enter': convertThenContinue }
  },

  addProseMirrorPlugins() {
    return [
      Suggestion<Emoji, Emoji>({
        pluginKey: new PluginKey('emojiSuggestion'),
        editor: this.editor,
        char: ':',
        floatingUi: suggestionPlacement,
        findSuggestionMatch: ({ $position }) => {
          const match = OPEN_CODE.exec(textBefore($position))
          if (!match) return null
          return {
            range: { from: $position.pos - match[0].length, to: $position.pos },
            query: match[1],
            text: match[0],
          }
        },
        allow: ({ state }) => !isInCode(state.selection.$from),
        // Nothing found: stay closed, so Enter and Esc keep their usual meaning
        shouldShow: ({ query }) => searchEmojis(query, 1).length > 0,
        items: ({ query }) => searchEmojis(query),
        command: ({ editor, range, props }) => {
          editor.view.dispatch(editor.state.tr.insertText(props.char, range.from, range.to))
          editor.view.focus()
        },
        render: () => {
          let list: VueRenderer | null = null
          let unmount: (() => void) | null = null
          return {
            onStart: (props) => {
              list = new VueRenderer(EmojiSuggestions, {
                editor: props.editor,
                props: { items: props.items, select: props.command },
              })
              if (list.element) unmount = props.mount(list.element as HTMLElement)
            },
            onUpdate: (props) => {
              // While searching, keep showing the previous emojis
              if (props.loading) return
              list?.updateProps({ items: props.items, select: props.command })
            },
            onKeyDown: ({ event }) => list?.ref?.onKeyDown(event) ?? false,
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
