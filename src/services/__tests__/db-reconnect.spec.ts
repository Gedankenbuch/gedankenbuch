import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import db from '../db'

const URL = 'http://couch.invalid/diary'
let respond: () => Promise<Response>
const fetchMock = vi.fn(() => respond())

const refused = (status: number, error: string) => async () =>
  new Response(JSON.stringify({ error, reason: 'no' }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
const unreachable = () => Promise.reject(new TypeError('Failed to fetch'))

vi.mock('pouchdb', async (original) => {
  const PouchDB = (await original<{ default: PouchDB.Static }>()).default
  return {
    default: PouchDB.defaults({ fetch: (() => fetchMock()) as unknown as typeof fetch } as never),
  }
})

describe('reconnecting to the sync server', () => {
  const statuses: string[] = []
  const start = () => db.startSync(URL, 'u', 'p', (s) => statuses.push(s))
  const waitFor = (n: number) => vi.waitFor(() => expect(statuses).toHaveLength(n))

  beforeEach(() => {
    statuses.length = 0
    fetchMock.mockClear()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    db.stopSync()
    vi.restoreAllMocks()
  })

  it('tries again as soon as the device is online', async () => {
    respond = unreachable
    start()
    await waitFor(1)
    window.dispatchEvent(new Event('online'))
    await waitFor(2)
    expect(statuses).toEqual(['offline', 'offline'])
  })

  it('tries again when the server is down', async () => {
    respond = refused(503, 'service_unavailable')
    start()
    await waitFor(1)
    expect(statuses).toEqual(['offline'])
  })

  it.each([
    [401, 'unauthorized', 'auth failed'],
    [403, 'forbidden', 'error'],
  ])('never repeats a refused login (%i)', async (code, error, status) => {
    respond = refused(code, error)
    start()
    await waitFor(1)
    expect(statuses).toEqual([status])
    const calls = fetchMock.mock.calls.length
    window.dispatchEvent(new Event('online'))
    await new Promise((r) => setTimeout(r, 100))
    expect(fetchMock).toHaveBeenCalledTimes(calls)
  })

  it('does not come back after sync was turned off', async () => {
    respond = unreachable
    start()
    await waitFor(1)
    db.stopSync()
    window.dispatchEvent(new Event('online'))
    await new Promise((r) => setTimeout(r, 100))
    expect(statuses).toEqual(['offline'])
  })
})
