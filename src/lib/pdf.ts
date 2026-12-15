import type { PDFDocument } from 'pdf-lib'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { createWorker } from 'tesseract.js'
import { zipSync } from 'fflate'
import type { Tool, Options, InputFile, SourceFile } from './model'
import { baseName, contentType, extension, group, sanitize } from './formats'
import { blobOf, canvas, canvasBlob, engineRoot, load, processImage, type Progress } from './processing'

const lib = () => load<typeof import('pdf-lib')>('pdf-lib.js')
export async function openPDF(file: Blob) {
  const js = await load<typeof import('pdfjs-dist')>('pdf.min.mjs')
  js.GlobalWorkerOptions.workerSrc = engineRoot + 'pdf.worker.min.mjs'
  return js.getDocument({data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false,
    cMapUrl: engineRoot + 'cmaps/', cMapPacked: true, standardFontDataUrl: engineRoot + 'standard_fonts/'}).promise
}

export type PdfImage = {id:string; page:number; width:number; height:number; blob:Blob}
type PdfImageData = {width:number; height:number; kind?:number; data?:Uint8Array|Uint8ClampedArray|ArrayBuffer|null; bitmap?:ImageBitmap}

const pdfSourceIds=new WeakMap<object,number>()
let nextPdfSourceId=0
export function pdfSourceKey(file: SourceFile) {
  const modified = 'lastModified' in file ? file.lastModified : 0
  const token = 'token' in file && file.token ? `:${encodeURIComponent(file.token)}` : ''
  let instance=pdfSourceIds.get(file as object)
  if(!instance){instance=++nextPdfSourceId;pdfSourceIds.set(file as object,instance)}
  return `${encodeURIComponent(file.name)}:${file.size}:${modified}${token}:source-${instance}`
}
export const pdfImageChoice = (file: SourceFile, imageId: string) => `${pdfSourceKey(file)}::${imageId}`

function imageCanvas(image: PdfImageData) {
  const width=Math.floor(image.width),height=Math.floor(image.height)
  if(width<1||height<1)throw new Error('أبعاد صورة PDF غير صالحة.')
  const output=canvas(width,height),ctx=output.getContext('2d',{willReadFrequently:true})!
  if(image.bitmap){ctx.drawImage(image.bitmap,0,0,width,height);return output}
  const source=image.data
  if(source){
    const bytes=source instanceof Uint8Array||source instanceof Uint8ClampedArray?source:new Uint8Array(source)
    const pixels=ctx.createImageData(width,height),rgba=pixels.data
    if(image.kind===3||bytes.length>=width*height*4){rgba.set(bytes.subarray(0,width*height*4))}
    else if(image.kind===2||bytes.length>=width*height*3){
      for(let src=0,dst=0;src+2<bytes.length&&dst<rgba.length;src+=3,dst+=4){rgba[dst]=bytes[src];rgba[dst+1]=bytes[src+1];rgba[dst+2]=bytes[src+2];rgba[dst+3]=255}
    }else if(image.kind===1||bytes.length>=Math.ceil(width/8)*height){
      const row=Math.ceil(width/8)
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const value=(bytes[y*row+(x>>3)]>>(7-(x&7)))&1,shade=value?255:0,at=(y*width+x)*4
        rgba[at]=rgba[at+1]=rgba[at+2]=shade;rgba[at+3]=255
      }
    }else throw new Error('صيغة صورة PDF غير مدعومة.')
    ctx.putImageData(pixels,0,0)
    return output
  }
  ctx.drawImage(image as unknown as CanvasImageSource,0,0,width,height)
  return output
}

function croppedImageCanvas(image: PdfImageData, crop:{x:number;y:number;w:number;h:number}){
  const source=imageCanvas(image)
  const sx=Math.max(0,Math.floor(crop.x)),sy=Math.max(0,Math.floor(crop.y))
  const width=Math.max(1,Math.min(source.width-sx,Math.ceil(crop.w)))
  const height=Math.max(1,Math.min(source.height-sy,Math.ceil(crop.h)))
  const output=canvas(width,height)
  output.getContext('2d')!.drawImage(source,sx,sy,width,height,0,0,width,height)
  source.width=0;source.height=0
  return output
}

async function resolvedPdfObject(page:PDFPageProxy,id:string):Promise<unknown>{
  const stores=[page.objs,page.commonObjs]
  for(const store of stores)if(store.has(id))return store.get(id)
  return new Promise(resolve=>{
    let settled=false
    const finish=(value:unknown)=>{if(settled)return;settled=true;clearTimeout(timer);resolve(value)}
    const timer=window.setTimeout(()=>finish(undefined),5000)
    for(const store of stores)try{store.get(id,finish)}catch{/* Try the next PDF.js object store. */}
  })
}

export async function scanPdfImages(file:Blob,progress:Progress=()=>{},signal?:AbortSignal){
  const pdf=await openPDF(file),js=await load<typeof import('pdfjs-dist')>('pdf.min.mjs'),images:PdfImage[]=[]
  const seen=new Set<string>(),maxImages=300
  async function append(image:unknown,id:string,pageNumber:number,dedupe?:string,crop?:{x:number;y:number;w:number;h:number}){
    if(!image||images.length>=maxImages||dedupe&&seen.has(dedupe))return
    if(dedupe)seen.add(dedupe)
    const data=image as PdfImageData
    if(!Number.isFinite(data.width)||!Number.isFinite(data.height)||data.width<2||data.height<2||data.width>32767||data.height>32767||data.width*data.height>96000000)return
    const output=crop?croppedImageCanvas(data,crop):imageCanvas(data)
    const width=output.width,height=output.height,blob=await canvasBlob(output)
    output.width=0;output.height=0
    if(blob.size)images.push({id,page:pageNumber,width,height,blob})
  }
  try{
    for(let pageNumber=1;pageNumber<=pdf.numPages&&images.length<maxImages;pageNumber++){
      signal?.throwIfAborted()
      const page=await pdf.getPage(pageNumber),list=await page.getOperatorList(),ops=js.OPS
      for(let op=0;op<list.fnArray.length&&images.length<maxImages;op++){
        signal?.throwIfAborted()
        const fn=list.fnArray[op],args=list.argsArray[op]||[],key=`p${pageNumber}-o${op}`
        if(fn===ops.paintImageXObject||fn===ops.paintImageXObjectRepeat){
          const objectId=args[0]
          if(typeof objectId==='string')await append(await resolvedPdfObject(page,objectId),key,pageNumber,`object:${objectId}`)
        }else if(fn===ops.paintInlineImageXObject){
          await append(args[0],key,pageNumber)
        }else if(fn===ops.paintInlineImageXObjectGroup){
          const [image,maps]=args as [PdfImageData,Array<{x:number;y:number;w:number;h:number}>]
          for(const [i,region] of (maps||[]).entries())await append(image,`${key}-g${i+1}`,pageNumber,undefined,region)
        }else if(fn===ops.paintImageMaskXObject||fn===ops.paintImageMaskXObjectRepeat){
          const mask=args[0] as {data:string|Uint8Array;width:number;height:number}
          const raw=typeof mask?.data==='string'?await resolvedPdfObject(page,mask.data):mask?.data
          const dedupe=typeof mask?.data==='string'?`mask:${mask.data}`:undefined
          if(raw instanceof Uint8Array||raw instanceof Uint8ClampedArray)await append({width:mask.width,height:mask.height,kind:1,data:raw},key,pageNumber,dedupe)
          else await append(raw,key,pageNumber,dedupe)
        }else if(fn===ops.paintImageMaskXObjectGroup){
          const masks=args[0] as Array<{data:string|Uint8Array;width:number;height:number}>
          for(const [i,mask] of (masks||[]).entries()){
            const raw=typeof mask.data==='string'?await resolvedPdfObject(page,mask.data):mask.data
            const dedupe=typeof mask.data==='string'?`mask:${mask.data}:${i}`:undefined
            if(raw instanceof Uint8Array||raw instanceof Uint8ClampedArray)await append({width:mask.width,height:mask.height,kind:1,data:raw},`${key}-g${i+1}`,pageNumber,dedupe)
            else await append(raw,`${key}-g${i+1}`,pageNumber,dedupe)
          }
        }
      }
      page.cleanup()
      progress(8+82*pageNumber/pdf.numPages)
    }
    return images
  }finally{await pdf.destroy()}
}

export async function extractPdfImages(files:{blob:Blob;sourceKey:string;name:string}[],selected:string[],progress:Progress,signal?:AbortSignal){
  const output:Record<string,Uint8Array>=Object.create(null)
  let completed=0,total=selected.length
  for(const [fileIndex,source] of files.entries()){
    signal?.throwIfAborted()
    const prefix=`${source.sourceKey}::`,chosen=new Set(selected.filter(id=>id.startsWith(prefix)).map(id=>id.slice(prefix.length)))
    if(!chosen.size)continue
    const images=await scanPdfImages(source.blob,value=>progress(8+78*(fileIndex+value/100)/files.length),signal)
    for(const image of images.filter(item=>chosen.has(item.id))){
      signal?.throwIfAborted()
      const stem=`${sanitize(baseName(source.name))}-page-${String(image.page).padStart(3,'0')}-image-${String(++completed).padStart(3,'0')}`
      let name=`${stem}.png`,suffix=2
      while(name in output)name=`${stem}-${suffix++}.png`
      output[name]=new Uint8Array(await image.blob.arrayBuffer())
      progress(88+12*completed/Math.max(1,total))
    }
  }
  if(!Object.keys(output).length)throw new Error('حدّد صورة واحدة على الأقل من المعاينة.')
  return blobOf(zipSync(output,{level:1}),'application/zip')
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

type MergeRaster={bitmap:ImageBitmap;bytes:Uint8Array}
function mergeGrid(count:number,landscape:boolean){
  if(landscape){
    if(count===2)return {columns:2,rows:1}
    if(count===4)return {columns:2,rows:2}
    if(count===6)return {columns:3,rows:2}
    return {columns:4,rows:2}
  }
  if(count===2)return {columns:1,rows:2}
  if(count===4)return {columns:2,rows:2}
  if(count===6)return {columns:2,rows:3}
  return {columns:2,rows:4}
}
function imageFit(bitmap:ImageBitmap,boxWidth:number,boxHeight:number){
  const scale=Math.min(boxWidth/bitmap.width,boxHeight/bitmap.height)
  const width=bitmap.width*scale,height=bitmap.height*scale
  return {width,height}
}
async function mergeRasters(files:InputFile[],opts:Options,progress:Progress,signal?:AbortSignal){
  const images:MergeRaster[]=[]
  for(const [index,file] of files.entries()){
    signal?.throwIfAborted()
    const blob=await processImage(file,'png',opts,false,value=>progress(5+35*(index+value/100)/files.length),signal)
    const [bitmap,bytes]=await Promise.all([createImageBitmap(blob),blob.arrayBuffer()])
    images.push({bitmap,bytes:new Uint8Array(bytes)})
  }
  return images
}
function drawFit(ctx:CanvasRenderingContext2D,bitmap:ImageBitmap,x:number,y:number,width:number,height:number){
  const fit=imageFit(bitmap,width,height)
  ctx.drawImage(bitmap,x+(width-fit.width)/2,y+(height-fit.height)/2,fit.width,fit.height)
}
async function stripCanvas(images:MergeRaster[],opts:Options,orientation:'horizontal'|'vertical',progress:Progress,signal?:AbortSignal){
  const margin=Math.round(Math.max(0,Math.min(30,opts.mergeMargin||0))*96/25.4)
  const gap=Math.round(margin*.6)
  const widths=images.map(image=>image.bitmap.width),heights=images.map(image=>image.bitmap.height)
  const width=orientation==='horizontal'?widths.reduce((a,b)=>a+b,0)+gap*(images.length-1)+2*margin:Math.max(...widths)+2*margin
  const height=orientation==='vertical'?heights.reduce((a,b)=>a+b,0)+gap*(images.length-1)+2*margin:Math.max(...heights)+2*margin
  const output=canvas(width,height),ctx=output.getContext('2d')!
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height)
  let cursor=orientation==='horizontal'?margin:margin
  for(const [index,image] of images.entries()){
    signal?.throwIfAborted()
    if(orientation==='horizontal'){
      const x=cursor,y=margin+(height-2*margin-image.bitmap.height)/2
      ctx.drawImage(image.bitmap,x,y)
      cursor+=image.bitmap.width+gap
    }else{
      const x=margin+(width-2*margin-image.bitmap.width)/2,y=cursor
      ctx.drawImage(image.bitmap,x,y)
      cursor+=image.bitmap.height+gap
    }
    progress(40+55*(index+1)/images.length)
    if(index===images.length-1)signal?.throwIfAborted()
  }
  return output
}
async function canvasAsPDF(output:HTMLCanvasElement){
  const {PDFDocument}=await lib(),doc=await PDFDocument.create()
  const image=await doc.embedPng(await (await canvasBlob(output)).arrayBuffer())
  const width=image.width*72/96,height=image.height*72/96
  doc.addPage([width,height]).drawImage(image,{x:0,y:0,width,height})
  return blobOf(await doc.save())
}
async function a4MergePDF(images:MergeRaster[],opts:Options,progress:Progress,signal?:AbortSignal){
  const {PDFDocument}=await lib(),doc=await PDFDocument.create()
  const landscape=opts.pageLayout==='a4-landscape'
  const pageWidth=landscape?841.89:595.28,pageHeight=landscape?595.28:841.89
  const margin=Math.max(0,Math.min(30,opts.mergeMargin||0))*72/25.4
  const gap=Math.min(18,margin*.6),count=opts.mergeCount||2
  const {columns,rows}=mergeGrid(count,landscape)
  const cellWidth=(pageWidth-2*margin-gap*(columns-1))/columns
  const cellHeight=(pageHeight-2*margin-gap*(rows-1))/rows
  const embedded=await Promise.all(images.map(image=>doc.embedPng(image.bytes)))
  const pageTotal=Math.ceil(images.length/count)
  for(let pageIndex=0;pageIndex<pageTotal;pageIndex++){
    signal?.throwIfAborted()
    const page=doc.addPage([pageWidth,pageHeight])
    const batch=images.slice(pageIndex*count,(pageIndex+1)*count)
    for(const [position,image] of batch.entries()){
      const column=position%columns,row=Math.floor(position/columns)
      const boxX=margin+column*(cellWidth+gap)
      const boxTop=margin+row*(cellHeight+gap)
      const fit=imageFit(image.bitmap,cellWidth,cellHeight)
      page.drawImage(embedded[pageIndex*count+position],{
        x:boxX+(cellWidth-fit.width)/2,
        y:pageHeight-boxTop-cellHeight+(cellHeight-fit.height)/2,
        width:fit.width,height:fit.height,
      })
    }
    progress(40+55*(pageIndex+1)/pageTotal)
  }
  return blobOf(await doc.save())
}
async function a4MergeImage(images:MergeRaster[],to:string,opts:Options,progress:Progress,signal?:AbortSignal){
  const landscape=opts.pageLayout==='a4-landscape',dpi=150
  const pageWidth=Math.round((landscape?297:210)*dpi/25.4),pageHeight=Math.round((landscape?210:297)*dpi/25.4)
  const count=opts.mergeCount||2,pageTotal=Math.ceil(images.length/count),separator=16
  const totalHeight=pageHeight*pageTotal+separator*Math.max(0,pageTotal-1)
  if(totalHeight>32767||pageWidth*totalHeight>96000000)throw new Error('صورة الطباعة طويلة جدًا. اختر PDF أو قلّل عدد الصور في هذه الدفعة.')
  const output=canvas(pageWidth,totalHeight),ctx=output.getContext('2d')!
  ctx.fillStyle='#e8edf4';ctx.fillRect(0,0,pageWidth,totalHeight)
  const margin=Math.round(Math.max(0,Math.min(30,opts.mergeMargin||0))*dpi/25.4)
  const gap=Math.min(40,Math.round(margin*.6)),{columns,rows}=mergeGrid(count,landscape)
  const cellWidth=(pageWidth-2*margin-gap*(columns-1))/columns
  const cellHeight=(pageHeight-2*margin-gap*(rows-1))/rows
  for(let pageIndex=0;pageIndex<pageTotal;pageIndex++){
    signal?.throwIfAborted()
    const top=pageIndex*(pageHeight+separator)
    ctx.fillStyle='#fff';ctx.fillRect(0,top,pageWidth,pageHeight)
    const batch=images.slice(pageIndex*count,(pageIndex+1)*count)
    for(const [position,image] of batch.entries()){
      const column=position%columns,row=Math.floor(position/columns)
      const x=margin+column*(cellWidth+gap),y=top+margin+row*(cellHeight+gap)
      drawFit(ctx,image.bitmap,x,y,cellWidth,cellHeight)
    }
    progress(40+55*(pageIndex+1)/pageTotal)
  }
  const outputBlob=await canvasBlob(output,contentType(to),opts.quality)
  output.width=0;output.height=0
  return outputBlob
}
async function mergedImageOutput(files:InputFile[],to:string,opts:Options,progress:Progress,signal?:AbortSignal){
  const images=await mergeRasters(files,opts,progress,signal)
  try{
    if(opts.mergeLayout==='a4'){
      if(to==='pdf')return await a4MergePDF(images,opts,progress,signal)
      return await a4MergeImage(images,to,opts,progress,signal)
    }
    const orientation=opts.mergeLayout==='horizontal'?'horizontal':'vertical'
    const output=await stripCanvas(images,opts,orientation,progress,signal)
    if(to==='pdf')return await canvasAsPDF(output)
    const blob=await canvasBlob(output,contentType(to),opts.quality)
    output.width=0;output.height=0
    return blob
  }finally{images.forEach(image=>image.bitmap.close())}
}

async function imagePage(doc: PDFDocument, file: InputFile, opts: Options, signal?: AbortSignal) {
  const blob = await processImage(file, 'jpg', opts, false, () => {}, signal)
  const image = await doc.embedJpg(await blob.arrayBuffer())
  if(opts.pageLayout==='a4-portrait'||opts.pageLayout==='a4-landscape'){
    const portrait=opts.pageLayout==='a4-portrait'
    const pageWidth=portrait?595.28:841.89,pageHeight=portrait?841.89:595.28,margin=Math.max(0,Math.min(30,opts.mergeMargin||0))*72/25.4
    const ratio=Math.min((pageWidth-margin*2)/image.width,(pageHeight-margin*2)/image.height)
    const width=image.width*ratio,height=image.height*ratio
    doc.addPage([pageWidth,pageHeight]).drawImage(image,{x:(pageWidth-width)/2,y:(pageHeight-height)/2,width,height})
    return
  }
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
export async function modifyPDF(files: InputFile[], tool: Tool, opts: Options, progress: Progress, signal?: AbortSignal, to='pdf') {
  if(tool==='split'){
    const {PDFDocument}=await lib()
    const source=await PDFDocument.load(await files[0].arrayBuffer(),{updateMetadata:false})
    const selected=pages(opts.pages,source.getPageCount()),outputs:Record<string,Uint8Array>=Object.create(null)
    for(const [index,pageNumber] of selected.entries()){
      signal?.throwIfAborted()
      const single=await PDFDocument.create(),[page]=await single.copyPages(source,[pageNumber-1])
      single.addPage(page)
      const stem=`page-${String(pageNumber).padStart(3,'0')}`
      let name=`${stem}.pdf`,suffix=2
      while(name in outputs)name=`${stem}-${suffix++}.pdf`
      outputs[name]=new Uint8Array(await single.save())
      progress(12+78*(index+1)/selected.length)
    }
    return blobOf(zipSync(outputs,{level:1}),'application/zip')
  }
  if (['protect', 'compress', 'pdfCompress'].includes(tool)) {
    const {createQpdf} = await load<typeof import('@mssio/qpdf-wasm')>('qpdf/index.js')
    const engine = await createQpdf()
    try {
      progress(32)
      const {output} = tool === 'protect'
        ? await engine.encrypt(files[0], {userPassword: opts.password, ownerPassword: opts.password, bits: 256})
        : await engine.compress(files[0], {level: 9})
      if (tool !== 'protect' && output.length >= files[0].size) return files[0]
      return blobOf(output)
    } finally { engine.terminate() }
  }
  if(tool==='merge'&&files.length&&files.every(file=>group(extension(file.name))==='image')&&(opts.mergeLayout!=='individual'||to!=='pdf'))
    return mergedImageOutput(files,to,opts,progress,signal)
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