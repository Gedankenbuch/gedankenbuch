import { usePagesStore } from '@/stores/pages'
import { isSameTag, otherName } from '@/utils/tags'

/**
 * What a label shows for a tag: the name of the person it belongs to, such as
 * "Dad", or the tag itself. People who share a name are told apart by the tag,
 * which is their full name.
 */
export function useTagLabel(): {
  labelOf: (tag: string) => string
  /** The tag, for a tooltip, if the label says something else */
  fullTag: (tag: string) => string | undefined
} {
  const pagesStore = usePagesStore()
  pagesStore.preload()

  function labelOf(tag: string): string {
    if (pagesStore.isTagHidden(tag)) return tag
    const page = pagesStore.byTag.get(tag)
    const called = page?.kind === 'person' && otherName({ name: tag, title: page.title })
    if (!called) return tag
    const isShared = [...pagesStore.byTag.values()].some(
      (p) => p !== page && p.kind === 'person' && isSameTag(p.title.trim(), called),
    )
    return isShared ? tag : called
  }

  const fullTag = (tag: string) => (labelOf(tag) === tag ? undefined : tag)

  return { labelOf, fullTag }
}
