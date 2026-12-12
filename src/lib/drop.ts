import { extension, fromMime } from './formats'
import type { Shortcut } from './model'

export function modifier(event: DragEvent, key: Shortcut) {
  return key === 'Ctrl' ? event.ctrlKey : key === 'Alt' ? event.altKey : event.shiftKey
}
export function inspectDrag(data: DataTransfer) {
  return [...new Set(Array.from(data.items).filter(i => i.kind === 'file').map(i => {
    const file = i.getAsFile()
    return file ? extension(file.name) : fromMime(i.type)
  }))]
}
async function directory(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) return [await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve,reject))]
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  const files: File[] = []
  while (true) {
    const items = await new Promise<FileSystemEntry[]>((resolve,reject) => reader.readEntries(resolve,reject))
    if (!items.length) break
    for (const item of items) files.push(...await directory(item))
  }
  return files
}
export async function droppedFiles(data: DataTransfer) {
  const files = Array.from(data.files)
  const entries = Array.from(data.items).map(i => i.webkitGetAsEntry?.()).filter((i): i is FileSystemEntry => !!i)
  if (!entries.some(e => e.isDirectory)) return files
  return (await Promise.all(entries.map(directory))).flat()
}