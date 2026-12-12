import { strToU8, zipSync } from 'fflate'
import type { PDFPageProxy } from 'pdfjs-dist'
import type { Options } from './model'
import { openPDF, pages, rasterPage } from './pdf'
import { blobOf, canvas, canvasBlob, load, type Progress } from './processing'

const ns = 'http://schemas.openxmlformats.org/'
const relationships = ns + 'officeDocument/2006/relationships'
const rels = (body: string) => strToU8(`<Relationships xmlns="${ns}package/2006/relationships">${body}</Relationships>`)
export const xml = (text: string) => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')

export function wordFile(body: string, images: Uint8Array[] = []) {
  const members: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
    '_rels/.rels': rels(`<Relationship Id="rId1" Type="${relationships}/officeDocument" Target="word/document.xml"/>`),
    'word/document.xml': strToU8(`<w:document xmlns:w="${ns}wordprocessingml/2006/main" xmlns:r="${relationships}" xmlns:wp="${ns}drawingml/2006/wordprocessingDrawing" xmlns:a="${ns}drawingml/2006/main" xmlns:pic="${ns}drawingml/2006/picture"><w:body>${body}</w:body></w:document>`),
  }
  if (images.length) members['word/_rels/document.xml.rels'] = rels(images.map((image,i) => {
    const path = `media/image${i+1}.png`
    members['word/'+path] = image
    return `<Relationship Id="rId${i+1}" Type="${relationships}/image" Target="${path}"/>`
  }).join(''))
  return blobOf(zipSync(members, {level:1}))
}

type Piece = {x:number; y:number; width:number; size:number; text:string; rtl:boolean}
type Line = {y:number; cells:Piece[]}
type Rect = {x:number; y:number; width:number; height:number}

// PDF positions glyphs, not paragraphs. Cluster baselines first and use repeated
// column boundaries to distinguish real table rows from gaps between words.
async function lines(page: PDFPageProxy) {
  const viewport = page.getViewport({scale:1})
  const text = await page.getTextContent()
  const tokens: Piece[] = []
  for (const item of text.items) {
    if (!('str' in item) || !item.str.trim()) continue
    const [x,y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5])
    tokens.push({x,y,width:item.width, size:item.height || 11, text:item.str.trim(), rtl:item.dir === 'rtl' || /[\u0590-\u08ff]/.test(item.str)})
  }
  const rows: Line[] = []
  for (const item of tokens.sort((a,b) => a.y-b.y)) {
    const row = rows[rows.length-1]
    if (row && item.y-row.y < Math.max(2,item.size*.34)) row.cells.push(item)
    else rows.push({y:item.y,cells:[item]})
  }
  for (const row of rows) {
    const cells: Piece[] = []
    for (const word of row.cells.sort((a,b) => a.x-b.x)) {
      const previous = cells[cells.length-1]
      const gap = previous && word.x-previous.x-previous.width
      if (!previous || gap > Math.max(13,word.size*1.25)) { cells.push(word); continue }
      const space = gap > word.size*.12 ? ' ' : ''
      previous.rtl ||= word.rtl
      previous.text = previous.rtl ? word.text + space + previous.text : previous.text + space + word.text
      previous.width = Math.max(previous.width,word.x+word.width-previous.x)
    }
    row.cells = cells
  }
  return rows
}

function paragraph(cells: Piece[], gap = 0) {
  const rtl = cells.some(c => c.rtl)
  const runs = (rtl ? [...cells].reverse() : cells).map((cell,i) => {
    const size = Math.round(Math.min(60,Math.max(7,cell.size))*2)
    return `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:cs="Arial"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${cell.rtl ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${i ? '  ' : ''}${xml(cell.text)}</w:t></w:r>`
  }).join('')
  return `<w:p><w:pPr>${rtl ? '<w:bidi/>' : ''}<w:spacing w:before="${Math.round(gap*20)}" w:after="0"/></w:pPr>${runs}</w:p>`
}
function aligned(row: Line, other: Line) {
  return other.cells.length === row.cells.length && row.cells.length > 1 && other.y-row.y < 65 &&
    row.cells.every((cell,i) => Math.min(Math.abs(cell.x-other.cells[i].x),Math.abs(cell.x+cell.width-other.cells[i].x-other.cells[i].width)) < 12)
}
function table(rows: Line[], width: number) {
  const cols = rows[0].cells
  const widths = cols.map((c,i) => Math.max(1,Math.round(20*((cols[i+1]?.x ?? width) - (i ? c.x : 0)))))
  const borders = ['top','left','bottom','right','insideH','insideV'].map(side => `<w:${side} w:val="single" w:sz="4" w:color="C5CFDD"/>`).join('')
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.map(row => `<w:tr>${row.cells.map(c => `<w:tc>${paragraph([c])}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`
}

// Use the rendered area of each image rather than embedding encoded PDF streams.
// This preserves masks, rotations and colour conversions without external links.
async function figureRects(page: PDFPageProxy) {
  const {OPS, Util} = await load<typeof import('pdfjs-dist')>('pdf.min.mjs')
  const {fnArray,argsArray} = await page.getOperatorList()
  const viewport = page.getViewport({scale:1})
  const stack: number[][] = [], boxes: Rect[] = []
  let matrix = viewport.transform
  for (const [index,op] of fnArray.entries()) {
    const args = argsArray[index]
    if (op === OPS.save || op === OPS.paintFormXObjectBegin) {
      stack.push(matrix)
      if (op === OPS.paintFormXObjectBegin && args[0]) matrix = Util.transform(matrix,args[0])
    } else if (op === OPS.restore || op === OPS.paintFormXObjectEnd) matrix = stack.pop() || viewport.transform
    else if (op === OPS.transform) matrix = Util.transform(matrix,args)
    else if (op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject) {
      const [x1,y1,x2,y2] = Util.getAxialAlignedBoundingBox([0,0,1,1],matrix)
      const x = Math.max(0,x1), y = Math.max(0,y1)
      const width = Math.min(viewport.width,x2)-x, height = Math.min(viewport.height,y2)-y
      if (width >= 8 && height >= 8 && width*height < .93*viewport.width*viewport.height) boxes.push({x,y,width,height})
    }
  }
  return boxes
}
function inlinePicture(id: number, width: number, height: number) {
  const size = `cx="${Math.round(width*12700)}" cy="${Math.round(height*12700)}"`
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent ${size}/><wp:docPr id="${id}" name="Image ${id}"/><a:graphic><a:graphicData uri="${ns}drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="image${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
}

export async function pdfWord(file: File, opts: Options, progress: Progress, signal?: AbortSignal) {
  const pdf = await openPDF(file)
  const images: Uint8Array[] = [], body: string[] = []
  let imageBytes = 0
  try {
    const selected = pages(opts.pages,pdf.numPages)
    for (const [i,n] of selected.entries()) {
      signal?.throwIfAborted()
      const page = await pdf.getPage(n)
      const {width,height,rotation} = page.getViewport({scale:1})
      const rows = opts.wordMode === 'visual' || rotation ? [] : await lines(page)
      const blocks: {y:number; content:string}[] = []
      for (let j = 0; j < rows.length; j++) {
        const row = rows[j], start = j
        while (j+1 < rows.length && aligned(rows[j],rows[j+1])) j++
        const gap = start ? Math.min(30,Math.max(0,row.y-rows[start-1].y-row.cells[0].size*1.25)) : 0
        blocks.push({y:row.y,content:j > start ? table(rows.slice(start,j+1),width) : paragraph(row.cells,gap)})
      }
      const boxes = rows.length ? await figureRects(page) : [{x:0,y:0,width,height}]
      const margin = rows.length ? 24 : 0
      if (boxes.length) {
        const scale = Math.min(2,3200/Math.max(width,height))
        const image = await rasterPage(pdf,n,scale)
        for (const box of boxes) {
          signal?.throwIfAborted()
          const crop = canvas(Math.ceil(box.width*scale),Math.ceil(box.height*scale))
          crop.getContext('2d')!.drawImage(image,-box.x*scale,-box.y*scale)
          const data = await canvasBlob(crop)
          crop.width = 0
          imageBytes += data.size
          if (imageBytes > 192 * 1024 ** 2) throw new Error('المستند كبير جدًا. حدّد مجموعة صفحات أصغر.')
          images.push(new Uint8Array(await data.arrayBuffer()))
          const factor = Math.max(.01, Math.min(1,(width-margin*2)/box.width,(height-margin*2-14)/box.height))
          blocks.push({y:box.y,content:inlinePicture(images.length,box.width*factor,box.height*factor)})
        }
        image.width = 0
      }
      body.push(...blocks.sort((a,b) => a.y-b.y).map(block => block.content))
      const section = `<w:sectPr><w:pgSz w:w="${Math.round(width*20)}" w:h="${Math.round(height*20)}"/><w:pgMar w:top="${margin*20}" w:bottom="${margin*20}" w:right="${margin*20}" w:left="${margin*20}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`
      body.push(i+1 === selected.length ? section : `<w:p><w:pPr><w:spacing w:after="0" w:line="20" w:lineRule="exact"/>${section}</w:pPr></w:p>`)
      page.cleanup()
      progress(10+80*(i+1)/selected.length)
    }
    return wordFile(body.join(''),images)
  } finally {await pdf.destroy()}
}
