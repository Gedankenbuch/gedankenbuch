import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import PouchDB from 'pouchdb'
import db from '../db'

const entry = (id: string) => ({
  _id: `entries/${id}`,
  date: '',
  timestamp: 1,
  title: id,
  content: '',
  wordCount: 0,
})

describe('changes that are not on the sync server yet', () => {
  let url: string
  const statuses: string[] = []
  const start = () => db.startSync(url, '', '', (s) => statuses.push(s))
  const unsynced = () => db.countUnsynced(url)
  const settled = () => expect.poll(unsynced, { timeout: 10000 }).toBe(0)

  beforeEach(async () => {
    url = `unsynced-remote-${Math.random()}`
    statuses.length = 0
    await db.reset()
  })
  afterEach(() => db.stopSync())

  it('are unknown before the first sync', async () => {
    await db.addEntry(entry('a'))
    expect(await unsynced()).toBeNull()
  })

  it('are counted while sync is stopped, and gone once it went on', async () => {
    await db.addEntry(entry('a'))
    start()
    await settled()
    db.stopSync()

    await db.addEntry(entry('b'))
    await db.updateEntry('entries/a', { title: 'changed' })
    expect(await unsynced()).toBe(2)
    await db.deleteEntry('entries/a')
    expect(await unsynced()).toBe(2)
    expect(await db.countUnsynced('another-server')).toBeNull()

    start()
    await settled()
    const server = new PouchDB(url, { adapter: 'memory' })
    expect((await server.get<{ title: string }>('entries/b')).title).toBe('b')
    await expect(server.get('entries/a')).rejects.toMatchObject({ status: 404 })
  }, 30000)

  it('do not include what came from the server', async () => {
    const server = new PouchDB(url, { adapter: 'memory' })
    await server.bulkDocs([entry('x'), entry('y')])
    start()
    await expect.poll(async () => (await db.listEntryIds()).length, { timeout: 10000 }).toBe(2)
    await settled()
    db.stopSync()
    expect(await unsynced()).toBe(0)
  }, 30000)
})
