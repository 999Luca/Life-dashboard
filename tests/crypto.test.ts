import { describe, expect, it } from 'vitest'
import { changePassword, createVault, openJSON, sealJSON, unlockVault, WrongPasswordError } from '@/lib/crypto/vault'

const fast = { memoryKiB: 1024, iterations: 1 }

describe('vault', () => {
  it('verschlüsselt und entschlüsselt', async () => {
    const { meta, dek } = await createVault('geheim123', fast)
    const sealed = await sealJSON(dek, { a: 1, t: 'Netflix' })
    expect(sealed.ct).not.toContain('Netflix')
    const dek2 = await unlockVault('geheim123', meta)
    expect(await openJSON(dek2, sealed)).toEqual({ a: 1, t: 'Netflix' })
  })
  it('falsches Passwort schlägt fehl', async () => {
    const { meta } = await createVault('richtig', fast)
    await expect(unlockVault('falsch', meta)).rejects.toBeInstanceOf(WrongPasswordError)
  })
  it('Passwortwechsel behält Daten', async () => {
    const { dek } = await createVault('alt', fast)
    const sealed = await sealJSON(dek, [1, 2, 3])
    const meta2 = await changePassword(dek, 'neu')
    const dek2 = await unlockVault('neu', meta2)
    expect(await openJSON(dek2, sealed)).toEqual([1, 2, 3])
  })
  it('AAD schützt vor Vertauschen', async () => {
    const { dek } = await createVault('x', fast)
    const sealed = await sealJSON(dek, 1, 'finance')
    await expect(openJSON(dek, sealed, 'other')).rejects.toBeTruthy()
  })
})
