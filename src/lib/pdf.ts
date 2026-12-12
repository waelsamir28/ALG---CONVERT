import type { PDFDocument } from 'pdf-lib'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { createWorker } from 'tesseract.js'
import { zipSync } from 'fflate'
import type { Tool, Options, InputFile } from './model'
import { contentType, extension } from './formats'
import { blobOf, canvas, canvasBlob, engineRoot, load, processImage, type Progress } from './processing'

const lib = () => load<typeof import('pdf-lib')>('pdf-lib.js')
export async function openPDF(file: Blob) {
  const js = await load<typeof import('pdfjs-dist')>('pdf.min.mjs')
  js.GlobalWorkerOptions.workerSrc = engineRoot + 'pdf.worker.min.mjs'
  return js.getDocument({data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false,
    cMapUrl: engineRoot + 'cmaps/', cMapPacked: true, standardFontDataUrl: engineRoot + 'standard_fonts/'}).promise
}
export function pages(range: string, max: number) {
  if (!range.trim()) return Array.from({length: max}, (_, i) => i + 1)
  const result: number[] = []
  for (const part of range.replace(/\s/g, '').split(/[,،]/)) {
    const [a, b = a] = part.split('-').map(Number)
    if (!/^\d+(-\d+)?$/.test(part) || Math.min(a,b) < 1 || Math.max(a,b) > max || Math.abs(a-b) + result.length > 10000) {
      throw new Error(`نطاق غير صحيح. عدد الصفحات ${max}.`)
    }
    for (let i = a; ; i += a < b ? 1 : -1) { result.push(i); if (i === b) break }
  }
  return result
}
export async function rasterPage(doc: PDFDocumentProxy, index: number, scale = 1.65) {
  const page = await doc.getPage(index)
  const viewport = page.getViewport({scale})
  const el = canvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
  await page.render({canvasContext: el.getContext('2d')!, viewport}).promise
  page.cleanup()
  return el
}
export async function readPDF(file: File, range: string, progress: Progress, signal?: AbortSignal) {
  const pdf = await openPDF(file)
  const pageText: string[] = []
  try {
    const indexes = pages(range, pdf.numPages)
    for (const [i, index] of indexes.entries()) {
      signal?.throwIfAborted()
      const text = await (await pdf.getPage(index)).getTextContent()
      pageText.push(text.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join(''))
      progress(8 + (i+1) / indexes.length * 68)
    }
  } finally { await pdf.destroy() }
  if (!pageText.join('').trim()) throw new Error('لا يوجد نص قابل للنسخ. استخدم أداة استخراج النصوص OCR.')
  return pageText.join('\n\n')
}
export async function recognize(file: InputFile, opts: Options, progress: Progress, signal?: AbortSignal) {
  const isPdf = extension(file.name) === 'pdf'
  const source = isPdf ? null : await processImage(file, 'png', opts, false, () => {}, signal)
  const pdf = isPdf ? await openPDF(file) : undefined
  const indexes = pages(opts.pages, pdf?.numPages || 1)
  let index = 0
  const worker = await createWorker(opts.lang, 1, {
    corePath: engineRoot.slice(0,-1), workerPath: engineRoot + 'worker.min.js', langPath: engineRoot.slice(0,-1), workerBlobURL: false,
    logger: e => { if (e.status === 'recognizing text') progress(12 + 84 * (index + e.progress) / indexes.length) },
  })
  const text: string[] = []
  try {
    for (const page of indexes) {
      signal?.throwIfAborted()
      const image = pdf ? await rasterPage(pdf, page, 2.4) : source!
      const {data} = await worker.recognize(image)
      text.push(data.text)
      index++
    }
  } finally { await worker.terminate(); await pdf?.destroy() }
  if (!text.join('').trim()) throw new Error('لم يتم التعرف على أي نص. جرّب صورة أوضح أو لغة أخرى.')
  return new Blob([text.join('\n\n')])
}
export async function pdfPicture(file: File, to: string, opts: Options, progress: Progress, signal?: AbortSignal) {
  const pdf = await openPDF(file)
  try {
    const indexes = pages(opts.pages, pdf.numPages)
    const sizes: number[] = []
    let width = 0
    for (const index of indexes) {
      const view = (await pdf.getPage(index)).getViewport({scale: 1.65})
      sizes.push(Math.ceil(view.height)); width = Math.max(width, Math.ceil(view.width))
    }
    const out = canvas(width, sizes.reduce((a,b) => a + b, 0))
    const ctx = out.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,width,out.height)
    let y = 0
    for (const [i,index] of indexes.entries()) {
      signal?.throwIfAborted()
      const page = await rasterPage(pdf, index)
      ctx.drawImage(page, Math.round((width-page.width)/2), y)
      y += sizes[i]
      page.width = 0
      progress(10 + 80 * (i+1) / indexes.length)
    }
    return canvasBlob(out, contentType(to), opts.quality)
  } finally { await pdf.destroy() }
}

async function imagePage(doc: PDFDocument, file: InputFile, opts: Options, signal?: AbortSignal) {
  const blob = await processImage(file, 'jpg', opts, false, () => {}, signal)
  const image = await doc.embedJpg(await blob.arrayBuffer())
  const scale = 72 / (opts.dpi || 96)
  const width = image.width * scale, height = image.height * scale
  doc.addPage([width, height]).drawImage(image, {x: 0, y: 0, width, height})
}
async function decorate(doc: PDFDocument, tool: Tool, text: string) {
  const {degrees, StandardFonts} = await lib()
  if (tool === 'number') {
    const font = await doc.embedFont(StandardFonts.Helvetica)
    doc.getPages().forEach((page, i) => {
      const number = String(i + 1)
      page.drawText(number, {font, size: 11, x: (page.getWidth() - font.widthOfTextAtSize(number, 11))/2, y: 15})
    })
  } else if (tool === 'watermark') {
    if (!text.trim()) throw new Error('أدخل نص العلامة المائية.')
    const el = canvas(1300, 200)
    const ctx = el.getContext('2d')!
    await document.fonts.ready
    ctx.font = 'bold 110px "Cairo Variable"'; ctx.textAlign = 'center'; ctx.fillStyle = '#525f79'
    ctx.fillText(text, 650, 134, 1210)
    const image = await doc.embedPng(await (await canvasBlob(el)).arrayBuffer())
    for (const page of doc.getPages()) {
      const width = page.getWidth() * .83, height = width * el.height / el.width
      page.drawImage(image, {x: page.getWidth()*.17, y: page.getHeight()/2 - width*.32, width, height, rotate: degrees(30), opacity: .28})
    }
  }
}
export async function modifyPDF(files: InputFile[], tool: Tool, opts: Options, progress: Progress, signal?: AbortSignal) {
  if (['protect', 'compress', 'pdfCompress', 'split'].includes(tool)) {
    const {createQpdf} = await load<typeof import('@mssio/qpdf-wasm')>('qpdf/index.js')
    const engine = await createQpdf()
    try {
      progress(32)
      if (tool === 'split') {
        const {outputs} = await engine.split(files[0])
        progress(74)
        return blobOf(zipSync(Object.fromEntries(outputs.map((out, i) => [`page-${i+1}.pdf`, out])), {level: 1}))
      }
      const {output} = tool === 'protect'
        ? await engine.encrypt(files[0], {userPassword: opts.password, ownerPassword: opts.password, bits: 256})
        : await engine.compress(files[0], {level: 9})
      if (tool !== 'protect' && output.length >= files[0].size) return files[0]
      return blobOf(output)
    } finally { engine.terminate() }
  }
  const {PDFDocument} = await lib()
  let result = await PDFDocument.create()
  for (const [i, file] of files.entries()) {
    signal?.throwIfAborted()
    if (extension(file.name) === 'pdf') {
      const original = await PDFDocument.load(await file.arrayBuffer(), {updateMetadata: false})
      const selected = pages(tool === 'merge' ? '' : opts.pages, original.getPageCount()).map(p => p - 1)
      for (const page of await result.copyPages(original, selected)) result.addPage(page)
    } else await imagePage(result, file, opts, signal)
    progress(10 + (i+1)/files.length * 62)
  }
  if (tool === 'merge' && opts.pages.trim()) {
    const ordered = await PDFDocument.create()
    const selected = pages(opts.pages, result.getPageCount()).map(index => index - 1)
    for (const page of await ordered.copyPages(result, selected)) ordered.addPage(page)
    result = ordered
  }
  await decorate(result, tool, opts.text)
  return blobOf(await result.save())
}

// Rasterized pages use the same local Cairo glyph shaping as the UI, including RTL.
export async function textToPDF(text: string, signal?: AbortSignal) {
  const { PDFDocument } = await lib()
  const doc = await PDFDocument.create()
  await document.fonts.ready
  const el = canvas(1240, 1754)
  const ctx = el.getContext('2d')!
  let y = 110
  const reset = () => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, el.width, el.height)
    ctx.fillStyle = '#151d32'; ctx.font = '500 27px "Cairo Variable"'; y = 110
  }
  const save = async () => {
    signal?.throwIfAborted()
    const img = await doc.embedPng(await (await canvasBlob(el)).arrayBuffer())
    doc.addPage([595,842]).drawImage(img, {x: 0, y: 0, width: 595, height: 842})
    reset()
  }
  reset()
  for (const para of text.replace(/\r\n?/g, '\n').split('\n')) {
    const rtl = /[\u0590-\u08ff]/.test(para)
    ctx.direction = rtl ? 'rtl' : 'ltr'; ctx.textAlign = 'start'
    let line = ''
    for (const word of para.match(/\s+|[^\s]{1,60}/gu) || []) {
      if (line && ctx.measureText(line+word).width > 1060) {
        ctx.fillText(line, rtl ? 1150 : 90, y, 1060); y += 47; line = ''
        if (y > 1660) await save()
      }
      line += word
    }
    ctx.fillText(line, rtl ? 1150 : 90, y, 1060); y += 47
    if (y > 1660) await save()
  }
  if (y !== 110 || doc.getPageCount() === 0) await save()
  return blobOf(await doc.save())
}