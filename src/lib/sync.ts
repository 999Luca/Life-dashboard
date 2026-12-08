import { supabase, currentUserId } from './supabase'
import type { Sealed, VaultMeta } from './crypto/vault'

/** Der verschlüsselte Finanz-Tresor als eine Zeile in Supabase (nur Chiffretext). */
export interface RemoteVault {
  meta: VaultMeta
  sealed: Sealed
  at: string
}

export async function pullVault(): Promise<RemoteVault | null> {
  const uid = await currentUserId()
  if (!supabase || !uid) return null
  const { data, error } = await supabase.from('vault').select('meta, iv, ciphertext, updated_at').eq('user_id', uid).maybeSingle()
  if (error) throw new Error(`Sync: ${error.message}`)
  if (!data) return null
  return { meta: data.meta as VaultMeta, sealed: { iv: data.iv, ct: data.ciphertext }, at: data.updated_at }
}

export async function pushVault(v: RemoteVault | null): Promise<void> {
  const uid = await currentUserId()
  if (!supabase || !uid) return
  if (!v) {
    const { error } = await supabase.from('vault').delete().eq('user_id', uid)
    if (error) throw new Error(error.message)
    return
  }
  const { error } = await supabase
    .from('vault')
    .upsert({ user_id: uid, meta: v.meta, iv: v.sealed.iv, ciphertext: v.sealed.ct, updated_at: v.at })
  if (error) throw new Error(`Sync: ${error.message}`)
}
