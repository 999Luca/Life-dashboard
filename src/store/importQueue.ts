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
  const buf = await file.arrayBuffer()
  const utf = new TextDecoder('utf-8').decode(buf)
  if (!utf.includes('�')) return utf
  return new TextDecoder('windows-1252').decode(buf)
}
