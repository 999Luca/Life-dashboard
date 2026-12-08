import { argon2id } from 'hash-wasm'

/**
 * Ende-zu-Ende-Verschlüsselung der Finanzdaten.
 * - Zufälliger Datenschlüssel (DEK, AES-256-GCM)
 * - Schlüssel-Schlüssel (KEK) aus dem Passwort per Argon2id
 * - DEK wird mit dem KEK verpackt gespeichert → Passwortwechsel ohne Neu-Verschlüsselung
 * Supabase / IndexedDB sehen nur VaultMeta + Chiffretext.
 */

export interface KdfParams {
  alg: 'argon2id'
  salt: string // base64
  memoryKiB: number
  iterations: number
  parallelism: number
}

export interface VaultMeta {
  v: 1
  kdf: KdfParams
  wrappedDek: string // base64 (AES-GCM verschlüsselter DEK)
  wrapIv: string
  createdAt: string
}

export interface Sealed {
  iv: string
  ct: string
}

const enc = new TextEncoder()
const dec = new TextDecoder()

export const b64 = {
  encode(buf: ArrayBuffer | Uint8Array): string {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
    let s = ''
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return btoa(s)
  },
  decode(s: string): Uint8Array<ArrayBuffer> {
    const bin = atob(s)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  },
}

const DEFAULT_KDF = { memoryKiB: 65536, iterations: 3, parallelism: 1 }

async function deriveKek(password: string, kdf: KdfParams): Promise<CryptoKey> {
  const raw = await argon2id({
    password: password.normalize('NFC'),
    salt: b64.decode(kdf.salt),
    parallelism: kdf.parallelism,
    iterations: kdf.iterations,
    memorySize: kdf.memoryKiB,
    hashLength: 32,
    outputType: 'binary',
  })
  return crypto.subtle.importKey('raw', new Uint8Array(raw), 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function createVault(password: string, kdfOverride?: Partial<KdfParams>): Promise<{ meta: VaultMeta; dek: CryptoKey }> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const kdf: KdfParams = { alg: 'argon2id', salt: b64.encode(salt), ...DEFAULT_KDF, ...kdfOverride }
  const dek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
  const meta = await wrap(dek, password, kdf)
  return { meta, dek }
}

async function wrap(dek: CryptoKey, password: string, kdf: KdfParams): Promise<VaultMeta> {
  const kek = await deriveKek(password, kdf)
  const raw = await crypto.subtle.exportKey('raw', dek)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const wrapped = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('glassy-dek-v1') }, kek, raw)
  return { v: 1, kdf, wrappedDek: b64.encode(wrapped), wrapIv: b64.encode(iv), createdAt: new Date().toISOString() }
}

export class WrongPasswordError extends Error {
  constructor() {
    super('Falsches Passwort')
  }
}

export async function unlockVault(password: string, meta: VaultMeta): Promise<CryptoKey> {
  const kek = await deriveKek(password, meta.kdf)
  try {
    const raw = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64.decode(meta.wrapIv), additionalData: enc.encode('glassy-dek-v1') },
      kek,
      b64.decode(meta.wrappedDek),
    )
    return crypto.subtle.importKey('raw', raw, 'AES-GCM', true, ['encrypt', 'decrypt'])
  } catch {
    throw new WrongPasswordError()
  }
}

export async function changePassword(dek: CryptoKey, newPassword: string): Promise<VaultMeta> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return wrap(dek, newPassword, { alg: 'argon2id', salt: b64.encode(salt), ...DEFAULT_KDF })
}

async function gzip(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof CompressionStream === 'undefined') return data
  const s = new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(s).arrayBuffer())
}
async function gunzip(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const s = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(s).arrayBuffer())
}

export async function sealJSON(dek: CryptoKey, value: unknown, aad = 'finance'): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = await gzip(enc.encode(JSON.stringify(value)))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, dek, plain)
  return { iv: b64.encode(iv), ct: b64.encode(ct) }
}

export async function openJSON<T>(dek: CryptoKey, sealed: Sealed, aad = 'finance'): Promise<T> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.decode(sealed.iv), additionalData: enc.encode(aad) }, dek, b64.decode(sealed.ct))
  const bytes = new Uint8Array(plain)
  // gzip-Magic 1f 8b
  const raw = bytes[0] === 0x1f && bytes[1] === 0x8b ? await gunzip(bytes) : bytes
  return JSON.parse(dec.decode(raw)) as T
}
