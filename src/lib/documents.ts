import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { baseName, extension, sheets } from './formats'
import { blobOf, load, type Progress } from './processing'
import { readPDF, textToPDF } from './pdf'
import { wordFile, xml } from './word'
import { uid } from './model'

export { xml }
function plain(html: string) {
  const template = document.createElement('template')
  template.innerHTML = html.replace(/<(br|\/p|\/tr|\/h\d|\/li|\/div)\b[^>]*>/gi, '\n')
  template.content.querySelectorAll('style, script, title, noscript, head').forEach(el => el.remove())
  return (template.content.textContent || '').replace(/\n\s*\n\s*\n/g,'\n\n').trim()
}
function parseXML(text: string) {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  return Array.from(doc.getElementsByTagNameNS('*','p')).map(p => p.textContent).join('\n')
}
const htmlEscape = (text: string) => text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
async function markdownHtml(source: string) {
  const {marked, Renderer} = await load<typeof import('marked')>('marked.js')
  const renderer = new Renderer()
  renderer.html = ({text}) => htmlEscape(text)
  renderer.image = ({text}) => htmlEscape(text || 'صورة Markdown')
  renderer.link = ({href, title, text}) => {
    const safe = /^(?:https?:|mailto:|#|\.\.?\/)/i.test(href)
    if (!safe) return text
    const caption = title ? ` title="${htmlEscape(title)}"` : ''
    return `<a href="${htmlEscape(href)}"${caption} rel="noopener noreferrer">${text}</a>`
  }
  const body = await marked.parse(source, {gfm:true, breaks:false, async:false, renderer})
  return `<!doctype html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Markdown</title></head><body>${body}</body></html>`
}
async function ebook(file: File, ext: string) {
  if (ext === 'mobi' || ext === 'azw3') {
    const parser = await load<typeof import('@lingo-reader/mobi-parser')>('mobi.js')
    const doc = await (ext === 'azw3' ? parser.initKf8File(file) : parser.initMobiFile(file))
    try { return doc.getSpine().map(ch => plain(doc.loadChapter(ch.id)?.html || '')).join('\n') }
    finally { doc.destroy() }
  }
  let bytes = 0
  const content = unzipSync(new Uint8Array(await file.arrayBuffer()), {filter(entry) {
    if (!/^(word\/document\.xml|ppt\/slides\/slide\d+\.xml|content\.xml|.*\.x?html?)$/i.test(entry.name)) return false
    bytes += entry.originalSize
    if (bytes > 128 * 1024 ** 2) throw new Error('حجم المستند بعد فك الضغط كبير جدًا.')
    return true
  }})
  return Object.keys(content).sort((a,b) => a.localeCompare(b, 'en', {numeric: true})).map(name => {
    const text = strFromU8(content[name])
    return ext === 'epub' ? plain(text) : parseXML(text)
  }).join('\n\n')
}
function docx(text: string) {
  const body = text.split(/\r?\n/).map(line => `<w:p>${/[\u0600-\u06ff]/.test(line) ? '<w:pPr><w:bidi/></w:pPr>' : ''}<w:r><w:t xml:space="preserve">${xml(line)}</w:t></w:r></w:p>`).join('')
  return wordFile(body + '<w:sectPr/>')
}
function epub(text: string, title: string) {
  const name = xml(title)
  const id = 'urn:uuid:' + uid()
  return blobOf(zipSync({
    mimetype: [strToU8('application/epub+zip'), {level: 0}],
    'META-INF/container.xml': strToU8('<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    'book.opf': strToU8(`<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${id}</dc:identifier><dc:title>${name}</dc:title><dc:language>ar</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z/,'Z')}</meta></metadata><manifest><item id="body" href="body.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest><spine><itemref idref="body"/></spine></package>`),
    'nav.xhtml': strToU8(`<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>${name}</title></head><body><nav epub:type="toc"><ol><li><a href="body.xhtml">${name}</a></li></ol></nav></body></html>`),
    'body.xhtml': strToU8(`<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${name}</title></head><body dir="auto"><p>${xml(text).replace(/\r?\n/g, '</p><p>')}</p></body></html>`),
  }))
}
async function table(file: File, ext: string, to: string, signal?: AbortSignal) {
  const lib = await load<typeof import('@e965/xlsx')>('xlsx.mjs')
  lib.set_cptable(await load('cpexcel.full.mjs'))
  const book = ext === 'json' ? lib.utils.book_new() : lib.read(await file.arrayBuffer(), {type: 'array', codepage: ['tsv','csv'].includes(ext) ? 65001 : undefined})
  if (ext === 'json') {
    const data = JSON.parse(await file.text())
    lib.utils.book_append_sheet(book, lib.utils.json_to_sheet(Array.isArray(data) ? data : [data]), 'Data')
  }
  const sheet = book.Sheets[book.SheetNames[0]]
  if (to === 'json') return new Blob([JSON.stringify(lib.utils.sheet_to_json(sheet), null, 2)])
  if (['txt','tsv','csv','pdf'].includes(to)) {
    const text = lib.utils.sheet_to_csv(sheet, {FS: to === 'csv' ? ',' : '\t'})
    return to === 'pdf' ? textToPDF(text, signal) : new Blob([to === 'txt' ? '' : '\uFEFF', text])
  }
  return new Blob([lib.write(book, {bookType: to as import('@e965/xlsx').BookType, type: 'array', compression: true})])
}

export async function convertDocument(file: File, to: string, range: string, progress: Progress, signal?: AbortSignal) {
  const ext = extension(file.name)
  if (sheets.includes(ext) || (ext === 'json' && ['xlsx','csv'].includes(to))) return table(file, ext, to, signal)
  if (ext === 'md' && to === 'html') {
    signal?.throwIfAborted()
    const output = await markdownHtml(await file.text())
    signal?.throwIfAborted()
    return new Blob([output], {type:'text/html;charset=utf-8'})
  }
  let text: string
  if (ext === 'pdf') text = await readPDF(file, range, progress, signal)
  else if (['docx','pptx','odt','odp','epub','mobi','azw3'].includes(ext)) text = await ebook(file, ext)
  else {
    text = await file.text()
    if (['html','xhtml','fb2'].includes(ext)) text = plain(text)
    else if (ext === 'rtf') text = text.replace(/\\par\b ?/g, '\n').replace(/\\u(-?\d+)\??/g, (_,n) => String.fromCharCode(+n)).replace(/\\[a-z]+-?\d* ?|[{}]/gi, '')
    else if (ext === 'md' && to !== 'md') text = text.replace(/^#+\s|\*\*|__|```\w*/gm,'')
  }
  if (!text.trim()) throw new Error('لم يتم العثور على نص قابل للتحويل في الملف.')
  const title = baseName(file.name)
  progress(78)
  if (to === 'docx') return docx(text)
  if (to === 'epub') return epub(text, title)
  if (to === 'pdf') return textToPDF(text, signal)
  if (to === 'rtf') return new Blob(['{\\rtf1\\ansi\\uc1 ', text.replace(/[{}\\]/g,'\\$&').replace(/[^\x00-\x7f]/g, ch => `\\u${(ch.charCodeAt(0)<<16)>>16}?`).replace(/\n/g,'\\par\n'), '}'])
  if (to === 'html') return new Blob([`<!doctype html><meta charset="utf-8"><title>${xml(title)}</title><main dir="auto" style="white-space:pre-wrap">${xml(text)}</main>`])
  return new Blob([to === 'md' && ext !== 'md' ? `# ${title}\n\n` : '', text])
}