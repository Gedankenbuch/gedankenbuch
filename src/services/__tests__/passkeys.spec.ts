import { describe, it, expect, vi, beforeEach } from 'vitest'
import { webcrypto, createHmac, randomBytes } from 'node:crypto'
import { registerPasskey, unlockPinWithPasskey } from '../passkeys'

vi.stubGlobal('crypto', webcrypto as unknown as Crypto)

// Fake platform authenticator: PRF output = HMAC(secret, salt), as in CTAP hmac-secret.
function fakeAuthenticator(
  secret: Buffer,
  opts: { prf?: boolean; resultsOnCreate?: boolean; reportsEnabled?: boolean } = {},
) {
  const prf = opts.prf ?? true
  const reportsEnabled = opts.reportsEnabled ?? true
  const rawId = new Uint8Array([1, 2, 3, 4]).buffer
  const evalPrf = (salt: BufferSource) =>
    new Uint8Array(createHmac('sha256', new Uint8Array(secret)).update(new Uint8Array(salt as ArrayBuffer)).digest())
      .buffer
  return {
    create: vi.fn(async (options: CredentialCreationOptions) => ({
      rawId,
      getClientExtensionResults: () =>
        prf && reportsEnabled
          ? {
              prf: {
                enabled: true,
                ...(opts.resultsOnCreate
                  ? { results: { first: evalPrf(options.publicKey!.extensions!.prf!.eval!.first) } }
                  : {}),
              },
            }
          : {},
    })),
    get: vi.fn(async (options: CredentialRequestOptions) => ({
      rawId,
      getClientExtensionResults: () =>
        prf ? { prf: { results: { first: evalPrf(options.publicKey!.extensions!.prf!.eval!.first) } } } : {},
    })),
  }
}

describe('passkey PRF unlock', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { location: { hostname: 'localhost' } })
  })

  it.each([false, true])('round-trips the PIN (results on create: %s)', async (resultsOnCreate) => {
    const auth = fakeAuthenticator(randomBytes(32), { resultsOnCreate })
    vi.stubGlobal('navigator', { credentials: auth })
    const res = await registerPasskey('4711')
    expect(res.status).toBe('ok')
    if (res.status !== 'ok') return
    expect(JSON.stringify(res.enrollment)).not.toContain('4711')
    expect(await unlockPinWithPasskey(res.enrollment)).toBe('4711')
    const getOpts = auth.get.mock.calls.at(-1)![0]
    expect(getOpts.publicKey!.userVerification).toBe('required')
  })

  it('fails to decrypt with a different authenticator secret', async () => {
    vi.stubGlobal('navigator', { credentials: fakeAuthenticator(randomBytes(32)) })
    const res = await registerPasskey('4711')
    if (res.status !== 'ok') throw new Error('expected ok')
    vi.stubGlobal('navigator', { credentials: fakeAuthenticator(randomBytes(32)) })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await unlockPinWithPasskey(res.enrollment)).toBeNull()
  })

  it('creates a discoverable passkey, which Chrome on Android needs for PRF', async () => {
    const auth = fakeAuthenticator(randomBytes(32))
    vi.stubGlobal('navigator', { credentials: auth })
    await registerPasskey('4711')
    const sel = auth.create.mock.calls[0]![0].publicKey!.authenticatorSelection!
    expect(sel.residentKey).toBe('required')
    expect(sel.requireResidentKey).toBe(true)
  })

  it('works when create does not report prf.enabled but get evaluates PRF', async () => {
    const auth = fakeAuthenticator(randomBytes(32), { reportsEnabled: false })
    vi.stubGlobal('navigator', { credentials: auth })
    const res = await registerPasskey('4711')
    expect(res.status).toBe('ok')
    if (res.status !== 'ok') return
    expect(await unlockPinWithPasskey(res.enrollment)).toBe('4711')
  })

  it('reports unsupported when the authenticator has no PRF', async () => {
    vi.stubGlobal('navigator', { credentials: fakeAuthenticator(randomBytes(32), { prf: false }) })
    expect((await registerPasskey('4711')).status).toBe('unsupported')
  })

  it('retries create with the plain pre-PRF options when the credential manager errors', async () => {
    const auth = fakeAuthenticator(randomBytes(32))
    vi.stubGlobal('navigator', { credentials: auth })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    auth.create.mockRejectedValueOnce(
      new DOMException('An unknown error occurred while talking to the credential manager.', 'NotReadableError'),
    )
    const res = await registerPasskey('4711')
    expect(res.status).toBe('ok')
    expect(auth.create).toHaveBeenCalledTimes(2)
    const retry = auth.create.mock.calls[1]![0].publicKey!
    expect(retry.extensions).toBeUndefined()
    expect(retry.authenticatorSelection!.residentKey).toBe('preferred')
    if (res.status !== 'ok') return
    expect(await unlockPinWithPasskey(res.enrollment)).toBe('4711')
  })

  it('does not retry when the user cancels', async () => {
    const auth = fakeAuthenticator(randomBytes(32))
    vi.stubGlobal('navigator', { credentials: auth })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    auth.create.mockRejectedValueOnce(new DOMException('cancelled', 'NotAllowedError'))
    expect((await registerPasskey('4711')).status).toBe('failed')
    expect(auth.create).toHaveBeenCalledTimes(1)
  })

  it('reports which step failed and the browser error', async () => {
    const auth = fakeAuthenticator(randomBytes(32))
    vi.stubGlobal('navigator', { credentials: auth })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    auth.create.mockRejectedValueOnce(new DOMException('The operation either timed out or was not allowed.', 'NotAllowedError'))
    expect(await registerPasskey('4711')).toEqual({
      status: 'failed',
      step: 'create',
      error: 'NotAllowedError: The operation either timed out or was not allowed.',
    })
    auth.get.mockRejectedValueOnce(new DOMException('A request is already pending.', 'InvalidStateError'))
    expect(await registerPasskey('4711')).toEqual({
      status: 'failed',
      step: 'prf',
      error: 'InvalidStateError: A request is already pending.',
    })
  })

  it('returns null when the user cancels', async () => {
    const auth = fakeAuthenticator(randomBytes(32))
    vi.stubGlobal('navigator', { credentials: auth })
    const res = await registerPasskey('4711')
    if (res.status !== 'ok') throw new Error('expected ok')
    auth.get.mockRejectedValueOnce(new DOMException('cancelled', 'NotAllowedError'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await unlockPinWithPasskey(res.enrollment)).toBeNull()
  })
})
