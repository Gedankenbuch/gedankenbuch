/**
 * Passkey (WebAuthn) unlock backed by the PRF extension.
 *
 * There is no server to verify an assertion signature, so a plain WebAuthn
 * "get" proves nothing to the app: any script could skip it. Instead the PIN is
 * encrypted with a key that only the authenticator can produce. The PRF
 * extension makes the authenticator compute HMAC(credentialSecret, salt) and
 * release it only after a successful user-verified ceremony. We derive an
 * AES-GCM key from that output with HKDF and use it to encrypt the PIN. Only
 * the ciphertext, IV, salt and credential ID are stored locally, so without the
 * authenticator (and the user's fingerprint/face/device PIN) the stored data
 * cannot be turned back into the PIN.
 */

const PASSKEY_TIMEOUT_MS = 60_000
/** When to give up on a request, before the browser does it with a dialog */
export const PASSKEY_ABORT_MS = 50_000

const HKDF_INFO = new TextEncoder().encode('gedankenbuch/biometric-unlock/v1')

export type BiometricEnrollment = {
  credentialId: string
  prfSalt: string
  iv: string
  wrappedPin: string
}

export type RegisterResult =
  | { status: 'ok'; enrollment: BiometricEnrollment }
  | { status: 'unsupported' } // authenticator has no PRF support
  | { status: 'failed'; step: 'create' | 'prf'; error: string } // cancelled or errored

export async function isPasskeySupported(): Promise<boolean> {
  return (
    window.PublicKeyCredential !== undefined &&
    typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function' &&
    (await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  )
}

function rpId(): string {
  return window.location.hostname
}

async function getPrfOutput(
  credentialId: Uint8Array<ArrayBuffer>,
  salt: Uint8Array<ArrayBuffer>,
  signal?: AbortSignal,
): Promise<ArrayBuffer | null> {
  const assertion = (await navigator.credentials.get({
    signal,
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      timeout: PASSKEY_TIMEOUT_MS,
      rpId: rpId(),
      allowCredentials: [{ id: credentialId, type: 'public-key' }],
      userVerification: 'required',
      extensions: { prf: { eval: { first: salt } } },
    },
  })) as PublicKeyCredential | null
  if (!assertion) return null
  const first = assertion.getClientExtensionResults().prf?.results?.first
  return first ? toArrayBuffer(first) : null
}

async function deriveAesKey(prfOutput: ArrayBuffer): Promise<CryptoKey> {
  const ikm = await crypto.subtle.importKey('raw', prfOutput, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: HKDF_INFO },
    ikm,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/**
 * `withPrf` asks for a discoverable passkey with PRF evaluated during create.
 * Without it, the options match the pre-PRF version that worked with Google
 * Password Manager on Android: no extensions and `residentKey: 'preferred'`.
 * PRF is then requested on the follow-up assertion, which GPM evaluates even
 * when it wasn't requested at creation.
 */
async function createCredential(withPrf: { first: BufferSource } | null): Promise<PublicKeyCredential | null> {
  return (await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'Gedankenbuch', id: rpId() },
      user: {
        id: crypto.getRandomValues(new Uint8Array(16)),
        name: 'Gedankenbuch',
        displayName: 'Gedankenbuch',
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' }, // ES256
        { alg: -257, type: 'public-key' }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        // Chrome on Android sends non-discoverable credentials to the legacy
        // FIDO2 path, which has no PRF. Only discoverable passkeys (Google
        // Password Manager or a third-party provider) support it there.
        residentKey: withPrf ? 'required' : 'preferred',
        requireResidentKey: !!withPrf,
      },
      timeout: PASSKEY_TIMEOUT_MS,
      attestation: 'none',
      ...(withPrf ? { extensions: { prf: { eval: withPrf } } } : {}),
    },
  })) as PublicKeyCredential | null
}

/** Errors from the platform/provider rather than the user cancelling. */
function isProviderError(error: unknown): boolean {
  const name = errorName(error)
  return name === 'NotReadableError' || name === 'UnknownError'
}

// DOMException is not always `instanceof Error` (e.g. across realms), so read the name directly.
function errorName(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : undefined
}

/**
 * Creates a passkey and encrypts `pin` with a key derived from its PRF output.
 * Returns 'unsupported' if the authenticator cannot evaluate PRF; in that case
 * nothing is stored and biometric unlock must not be enabled.
 */
export async function registerPasskey(pin: string): Promise<RegisterResult> {
  const prfSalt = crypto.getRandomValues(new Uint8Array(32))
  let credential: PublicKeyCredential | null
  try {
    credential = await createCredential({ first: prfSalt })
  } catch (error) {
    // On some Android setups (seen with Google Password Manager and Bitwarden)
    // create fails with "unknown error ... talking to the credential manager"
    // when PRF or a required resident key is requested. Retry once with the
    // plain options that worked before PRF; the PRF output is then fetched
    // with an assertion below.
    if (!isProviderError(error)) {
      console.error('Passkey registration failed:', error)
      return { status: 'failed', step: 'create', error: describeError(error) }
    }
    console.warn('Passkey creation with PRF failed, retrying with plain options:', error)
    try {
      credential = await createCredential(null)
    } catch (retryError) {
      console.error('Passkey registration failed:', retryError)
      return { status: 'failed', step: 'create', error: describeError(retryError) }
    }
  }
  if (!credential) return { status: 'failed', step: 'create', error: 'no credential returned' }

  // `enabled` is not reliable: some providers (Samsung Pass, some password
  // manager apps on Android) omit it or report false on create but still
  // evaluate PRF on get. So unless create already returned the output, ask for
  // it with an assertion and only give up if that returns nothing.
  const prf = credential.getClientExtensionResults().prf
  const rawId = new Uint8Array(credential.rawId)
  try {
    // Some authenticators return the PRF result during create; most only during get.
    const prfOutput = prf?.results?.first
      ? toArrayBuffer(prf.results.first)
      : await getPrfOutput(rawId, prfSalt)
    if (!prfOutput) return { status: 'unsupported' }

    const key = await deriveAesKey(prfOutput)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(pin),
    )
    return {
      status: 'ok',
      enrollment: {
        credentialId: encodeB64Url(rawId),
        prfSalt: encodeB64Url(prfSalt),
        iv: encodeB64Url(iv),
        wrappedPin: encodeB64Url(new Uint8Array(ciphertext)),
      },
    }
  } catch (error) {
    console.error('Passkey PRF evaluation failed:', error)
    return { status: 'failed', step: 'prf', error: describeError(error) }
  }
}

/**
 * Runs a user-verified WebAuthn ceremony and decrypts the PIN with the PRF
 * output. Returns null if the user cancels, the authenticator is unavailable,
 * or decryption fails (AES-GCM authenticates the ciphertext).
 *
 * When a request times out, browsers report it in a dialog of their own that
 * has to be dismissed. An aborted request just disappears, so by default this
 * aborts shortly before the timeout. A `signal` passed in must do the same.
 */
export async function unlockPinWithPasskey(
  enrollment: BiometricEnrollment,
  signal: AbortSignal = AbortSignal.timeout(PASSKEY_ABORT_MS),
): Promise<string | null> {
  try {
    const prfOutput = await getPrfOutput(
      decodeB64Url(enrollment.credentialId),
      decodeB64Url(enrollment.prfSalt),
      signal,
    )
    if (!prfOutput) return null
    const key = await deriveAesKey(prfOutput)
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: decodeB64Url(enrollment.iv) },
      key,
      decodeB64Url(enrollment.wrappedPin),
    )
    return new TextDecoder().decode(plain)
  } catch (error) {
    if (!signal.aborted) console.error('Passkey authentication failed:', error)
    return null
  }
}

/** Short, user-reportable description of a WebAuthn error (no secrets). */
function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message ? `${error.name}: ${error.message}` : error.name
  }
  return String(error)
}

function toArrayBuffer(source: BufferSource): ArrayBuffer {
  if (source instanceof ArrayBuffer) return source
  const view = new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
  return view.slice().buffer
}

export function decodeB64Url(id: string): Uint8Array<ArrayBuffer> {
  const binaryString = atob(id.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(binaryString.length)
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return bytes
}

export function encodeB64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}
