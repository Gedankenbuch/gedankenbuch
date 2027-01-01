import { describe, expect, it } from 'vitest'
import { asAudioBlob, audioTypeOf } from '../audioAttachment'

describe('audioTypeOf', () => {
  it.each([
    ['song.mp3', 'audio/mpeg', 'audio/mpeg'],
    ['song.mp3', 'audio/mp3', 'audio/mp3'],
    ['song.mp3', '', 'audio/mpeg'],
    ['song.mp3', undefined, 'audio/mpeg'],
    ['song.MP3', 'application/octet-stream', 'audio/mpeg'],
    ['song.mp3', 'video/mpeg', 'audio/mpeg'],
    ['Interview 1.2.m4a', 'video/mp4', 'audio/mp4'],
    ['no-extension', 'audio/ogg', 'audio/ogg'],
  ])('%s with type %s is audio', (name, type, expected) => {
    expect(audioTypeOf(name, type)).toBe(expected)
  })

  it.each([
    ['photo.jpg', 'image/jpeg'],
    ['photo.mp3', 'image/jpeg'],
    ['notes.pdf', 'application/octet-stream'],
    ['clip.mp4', 'video/mp4'],
    ['mystery', ''],
  ])('%s with type %s is not', (name, type) => {
    expect(audioTypeOf(name, type)).toBeNull()
  })
})

it('gives a file without a type an audio type', () => {
  expect(asAudioBlob(new Blob(['x']), 'song.mp3', '').type).toBe('audio/mpeg')
})
