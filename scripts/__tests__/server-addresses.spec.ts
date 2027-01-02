import { describe, expect, it } from 'vitest'
import { SERVER_ADDRESSES } from '../server-addresses'

const fromServer = (address: string) => SERVER_ADDRESSES.some((pattern) => pattern.test(address))

describe('SERVER_ADDRESSES', () => {
  it.each(['/self-host/setup.tar.gz', '/preview-de.jpg', '/sitemap.xml', '/robots.txt?a=b'])(
    'leaves %s to the server',
    (address) => expect(fromServer(address)).toBe(true),
  )

  it.each(['/', '/?start&lang=de', '/?q=a.b', '/docs/de/sync', '/collections/abc-123', '/settings'])(
    'opens the app at %s',
    (address) => expect(fromServer(address)).toBe(false),
  )
})
