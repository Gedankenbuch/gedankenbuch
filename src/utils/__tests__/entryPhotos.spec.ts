import { describe, expect, it } from 'vitest'
import type { Entry, PhotoView } from '@/types'
import { changePhotoView, entryPhotos } from '../entryPhotos'

const names = (photoView?: PhotoView) =>
  entryPhotos({
    _attachments: {
      'a.jpg': { content_type: 'image/jpeg' },
      'voice.webm': { content_type: 'audio/webm' },
      'b.jpg': { content_type: 'image/jpeg' },
      'c.jpg': { content_type: 'image/jpeg' },
    },
    photoView,
  } as unknown as Entry).map((p) => p.name)

describe('entryPhotos', () => {
  it('puts the main picture first', () => {
    expect(names()).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
    expect(names({ main: 'b.jpg' })).toEqual(['b.jpg', 'a.jpg', 'c.jpg'])
    expect(names({ main: 'deleted.jpg' })).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
  })
})

describe('changePhotoView', () => {
  const spot = { x: 0.2, y: 0.8 }

  it('changes one picture and keeps the rest', () => {
    const view = changePhotoView({ main: 'a.jpg' }, 'b.jpg', { focus: spot })
    expect(view).toEqual({ main: 'a.jpg', focus: { 'b.jpg': spot } })
    expect(changePhotoView(view, 'b.jpg', { main: true })).toEqual({
      main: 'b.jpg',
      focus: { 'b.jpg': spot },
    })
    // Only the main one can stop being it
    expect(changePhotoView(view, 'b.jpg', { main: false })).toEqual(view)
  })

  it('leaves nothing behind when all is automatic again', () => {
    expect(changePhotoView({ focus: { 'a.jpg': spot } }, 'a.jpg', { focus: null })).toBeUndefined()
    expect(changePhotoView({ main: 'a.jpg' }, 'a.jpg', { main: false })).toBeUndefined()
  })
})
