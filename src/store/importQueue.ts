import { create } from 'zustand'

export interface PendingFile {
  id: string
  name: string
  text: string
}

interface Q {
  files: PendingFile[]
  add(f: PendingFile[]): void
  remove(id: string): void
  clear(): void
}

export const useImportQueue = create<Q>((set) => ({
  files: [],
  add: (f) => set((s) => ({ files: [...s.files, ...f] })),
  remove: (id) => set((s) => ({ files: s.files.filter((x) => x.id !== id) })),
  clear: () => set({ files: [] }),
}))

/** Bank-CSVs sind oft Windows-1252 statt UTF-8 */
export async function readCsvFile(file: File): Promise<string> {
  let buf: ArrayBuffer
  try {
    buf = await file.arrayBuffer()
  } catch {
    throw new Error(`„${file.name}“ konnte nicht gelesen werden – liegt sie evtl. nur in iCloud? In der Dateien-App einmal antippen/laden und erneut versuchen.`)
  }
  const head = new Uint8Array(buf.slice(0, 8))
  const magic = String.fromCharCode(...head.slice(0, 4))
  if (magic.startsWith('PK')) throw new Error(`„${file.name}“ ist eine Excel-/ZIP-Datei. Bitte in der Banking-App als CSV exportieren.`)
  if (magic === '%PDF') throw new Error(`„${file.name}“ ist ein PDF. Bitte in der Banking-App als CSV exportieren.`)
  if (head.includes(0)) throw new Error(`„${file.name}“ ist keine Textdatei (CSV).`)
  const utf = new TextDecoder('utf-8').decode(buf)
  if (!utf.includes('�')) return utf
  return new TextDecoder('windows-1252').decode(buf)
}
