import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import type { Page } from '@/types/page'
import NewPageModal from '../NewPageModal.vue'
import PageEditForm from '../PageEditForm.vue'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

const page = (kind: string, title: string, more: Partial<Page> = {}): Page => ({
  _id: `pages/${title}`,
  kind,
  title,
  tag: title,
  content: '',
  ...more,
})
const anna = page('person', 'Anna', { group: 'Family' })

function setup() {
  const store = usePagesStore()
  store.pages = [
    anna,
    page('person', 'Ben', { group: 'Work' }),
    page('person', 'Secret', { group: 'Therapy', restricted: true }),
    page('other', 'Diving', { group: 'Hobbies' }),
  ]
  return {
    create: vi.spyOn(store, 'create').mockResolvedValue(anna),
    update: vi.spyOn(store, 'update').mockResolvedValue(anna),
  }
}

const EntryEditor = { template: '<div />', methods: { getDraft: () => null } }
const global = { stubs: { teleport: true, EntryEditor } }
type Wrapper = ReturnType<typeof mount>
const group = (w: Wrapper) => w.find<HTMLInputElement>('[data-test=page-group]')
const options = (w: Wrapper) =>
  w.findAll('[data-test=group-option]').map((o) => o.text().replace('+ ', ''))

describe('the group of a collection', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('is chosen from those of the same kind, or typed', async () => {
    const { create } = setup()
    const wrapper = mount(NewPageModal, {
      props: { tagCounts: new Map(), initialKind: 'journey' },
      global,
    })
    expect(group(wrapper).exists()).toBe(false)
    await wrapper.find('[data-test=kind-other]').trigger('click')
    expect(options(wrapper)).toEqual(['Hobbies'])
    await wrapper.find('[data-test=group-option]').trigger('click')
    expect(group(wrapper).element.value).toBe('Hobbies')

    // Without the one that only a locked person has
    await wrapper.find('[data-test=kind-person]').trigger('click')
    expect(group(wrapper).element.value).toBe('')
    expect(options(wrapper)).toEqual(['Family', 'Work'])
    await wrapper.find('[data-test=page-name]').setValue('Carl')
    await group(wrapper).setValue(' work ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(create.mock.calls[0][0]).toMatchObject({ title: 'Carl', group: 'Work' })
  })

  it('offers those of locked collections once they are unlocked', () => {
    setup()
    useLockStore().entriesUnlocked = true
    expect(usePagesStore().groupsOf('person', 'en')).toEqual(['Family', 'Therapy', 'Work'])
  })

  const edit = async (change: (w: Wrapper) => Promise<unknown>) => {
    const { update } = setup()
    update.mockClear()
    const wrapper = mount(PageEditForm, { props: { page: anna }, global })
    await flushPromises()
    await change(wrapper)
    wrapper.findComponent(EntryEditor).vm.$emit('done')
    await flushPromises()
    return update.mock.calls[0]?.[1]
  }

  it('can be changed and removed', async () => {
    expect(await edit((w) => group(w).setValue('Friends'))).toEqual({ group: 'Friends' })
    expect(await edit((w) => group(w).setValue(''))).toEqual({ group: undefined })
    expect(await edit(async () => {})).toBeUndefined()
  })

  it('goes when the kind changes, and comes back with it', async () => {
    const kind = (w: Wrapper, k: string) => w.find(`[data-test=kind-${k}]`).trigger('click')
    expect(await edit((w) => kind(w, 'journey'))).toEqual({ kind: 'journey', group: undefined })
    expect(
      await edit(async (w) => {
        await kind(w, 'other')
        expect(group(w).element.value).toBe('')
        await kind(w, 'person')
      }),
    ).toBeUndefined()
  })
})
