import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Upload } from 'lucide-react'
import { readCsvFile, useImportQueue } from '@/store/importQueue'
import { uid } from '@/lib/format'

/** CSV-Dateien überall auf der Seite ablegen → Import */
export function GlobalDrop() {
  const [over, setOver] = useState(false)
  const add = useImportQueue((s) => s.add)
  const nav = useNavigate()
  useEffect(() => {
    let depth = 0
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setOver(true)
    }
    const leave = () => {
      depth = Math.max(0, depth - 1)
      if (!depth) setOver(false)
    }
    const overH = (e: DragEvent) => hasFiles(e) && e.preventDefault()
    const drop = async (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setOver(false)
      const files = [...(e.dataTransfer?.files ?? [])]
      if (!files.length) return
      const read = await Promise.allSettled(files.map(async (f) => ({ id: uid(), name: f.name, text: await readCsvFile(f) })))
      const ok = read.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      if (!ok.length) return
      add(ok)
      nav('/finanzen/import')
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', overH)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', overH)
      window.removeEventListener('drop', drop)
    }
  }, [add, nav])
  if (!over) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] grid place-items-center bg-blue-500/20 backdrop-blur-md">
      <div className="glass-strong flex flex-col items-center gap-3 rounded-[32px] border-2 border-dashed border-blue-400 px-12 py-10">
        <Upload size={40} className="text-accent-glow" />
        <div className="font-display text-xl font-semibold">CSV hier ablegen</div>
        <div className="text-muted text-sm">VR-Bank, ING & andere – mehrere Dateien gehen auch</div>
      </div>
    </div>
  )
}
