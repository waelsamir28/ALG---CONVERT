import { openDB, type DBSchema } from 'idb'
import { useEffect, useState } from 'react'
import type { RecordItem, WatchFolder } from './model'
import { baseName, extension } from './formats'

interface Database extends DBSchema {
  history: { key: string; value: RecordItem }
  folders: { key: string; value: WatchFolder }
  location: { key: string; value: FileSystemDirectoryHandle }
}
let database: ReturnType<typeof openDB<Database>> | undefined
export function db() {
  database ??= openDB<Database>('alg-convert', 1, {
    upgrade(conn) {
      conn.createObjectStore('history', { keyPath: 'id' })
      conn.createObjectStore('folders', { keyPath: 'id' })
      conn.createObjectStore('location')
    },
  })
  return database
}
export function useStored<T>(key: string, initial: T, hydrate?: (value: T) => T) {
  const [state, setState] = useState<T>(() => {
    try {
      const value = localStorage.getItem('alg.' + key)
      if (!value) return initial
      const saved = JSON.parse(value)
      return hydrate ? hydrate(saved) : saved
    } catch { return initial }
  })
  useEffect(() => {
    try { localStorage.setItem('alg.' + key, JSON.stringify(state)) } catch { /* Private browsing */ }
  }, [state, key])
  return [state, setState] as const
}
export function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
export async function grant(handle: FileSystemDirectoryHandle, request = false) {
  const mode = {mode: 'readwrite'} as const
  if (await handle.queryPermission(mode) === 'granted') return
  if (!request || await handle.requestPermission(mode) !== 'granted') throw new Error('يلزم منح إذن الوصول للمجلد مجددًا.')
}

// Serialize name allocation within this page so parallel jobs don't pick the same name.
const pending = new Set<string>()
export async function writeUnique(handle: FileSystemDirectoryHandle, name: string, blob: Blob) {
  let candidate = name
  for (let suffix = 2; ; suffix++) {
    const key = handle.name + '/' + candidate.toLowerCase()
    if (!pending.has(key)) {
      pending.add(key)
      try {
        try { await handle.getFileHandle(candidate) } catch (error) {
          if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error
          const file = await handle.getFileHandle(candidate, { create: true })
          const writer = await file.createWritable()
          await writer.write(blob)
          await writer.close()
          if ((await file.getFile()).size !== blob.size) throw new Error('لم يكتمل حفظ الملف')
          return candidate
        }
      } finally { pending.delete(key) }
    }
    candidate = `${baseName(name)} (${suffix}).${extension(name)}`
  }
}