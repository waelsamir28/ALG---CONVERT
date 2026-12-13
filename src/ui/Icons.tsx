import { ScanLine, AudioLines } from 'lucide-react'
import { useId } from 'react'
import { Archive, BookText, Box, Crop, FileDigit, FileLock2, Files, FileText, FlipHorizontal2, Frame, Grid2X2, ImageDown, Images, Map, Maximize, PenLine, RotateCw, Scissors, Shrink, Stamp, SwatchBook, Type } from 'lucide-react'
import type { Tool } from '../lib/model'
import { group } from '../lib/formats'

export function Logo() {
  return <span className="brand"><img src="./art/brand.png" width="41" height="38" alt=""/><b dir="ltr">ALG-CONVERT</b></span>
}

export function RingIcon({ size = 20 }: {size?: number}) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="12" cy="12" r="8.6" strokeWidth="4.4" strokeDasharray="6.9 2.106" transform="rotate(7 12 12)"/>
    <circle cx="12" cy="12" r="3.4" strokeWidth="1.65"/>
  </svg>
}

const secondaryIcons = {
  upscale: ScanLine, word: FileText, transcribe: AudioLines, rename: PenLine, data: FileText, subtitle: FileText, model: Box,
  convert: Files, resize: Maximize, rotate: RotateCw, cutout: SwatchBook, trace: PenLine, crop: Crop, pixel: Grid2X2,
  split: Scissors, extract: FileText, pdfImages: Images, watermark: Stamp, number: FileDigit, protect: FileLock2, long: ImageDown,
  pdfCompress: Shrink, trim: Scissors, frame: Frame, archive: Archive, document: BookText, font: Type, drawing: Box, map: Map,
}
const palette: Record<string, [string, string, string]> = {
  image: ['#69c7ff', '#2666f6', '#cee4ff'], compress: ['#be97ff', '#7740f5', '#e0d2ff'],
  merge: ['#ff8580', '#ef363e', '#ffc2c1'], video: ['#4adfb3', '#02ae80', '#adf0df'],
  audio: ['#ffbf51', '#ff7527', '#ffe2b7'], ocr: ['#42d4f1', '#029ac9', '#cdf5ff'],
}

export function ToolIcon({ tool, size = 50 }: { tool: Tool; size?: number }) {
  const key = useId().replace(/:/g, '')
  if (!palette[tool]) {
    const Icon = secondaryIcons[tool as keyof typeof secondaryIcons] || FlipHorizontal2
    return <span className="tool-generic" style={{width: size, height: size}}><Icon size={size * 0.57}/></span>
  }
  const [start, end, back] = palette[tool]
  const fill = `url(#${key})`
  return <svg width={size} height={size} viewBox="0 0 56 56" fill="none" aria-hidden="true" className="tool-svg">
    <defs>
      <linearGradient id={key} x1=".15" y1="0" x2=".74" y2="1">
        <stop stopColor={start}/><stop offset="1" stopColor={end}/>
      </linearGradient>
      <linearGradient id={`${key}b`} x1=".35" y1="0" x2=".6" y2="1">
        <stop stopColor="white"/><stop offset="1" stopColor={back}/>
      </linearGradient>
    </defs>
    {tool === 'image' && <>
      <rect x="5" y="9" width="40" height="36" rx="7.6" transform="rotate(-11 25 27)" fill={back}/>
      <rect x="9" y="13" width="43" height="36" rx="8" fill={fill}/>
      <circle cx="22" cy="24" r="4" fill="white"/>
      <path d="M14 40l7.7-8.2c1.6-1.8 3.2-1.8 5 0l3.2 3.2 7-9.1q2.3-3.2 4.9 0L47 33v7.1a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z" fill={`url(#${key}b)`}/>
    </>}
    {tool === 'compress' && <>
      <path d="M4 17a7 7 0 0 1 7-7h10c4 0 6 6 10 6h14a7 7 0 0 1 7 7v16c0 5-3 8-8 8H12c-5 0-8-3-8-8z" fill={back}/>
      <path d="M4 24a6 6 0 0 1 6-6h36a6 6 0 0 1 6 6v16a8 8 0 0 1-8 8H12a8 8 0 0 1-8-8z" fill={fill}/>
      <path fill="white" d="M25 18h4v3h-4zm4 3h4v3h-4zm-4 3h4v3h-4zm4 3h4v3h-4zm-4 3h4v3h-4z"/>
      <path fill={`url(#${key}b)`} fillRule="evenodd" d="M25 34h7l1.5 7a2 2 0 0 1-2 2.5h-6A2 2 0 0 1 23.6 41zm2 5v2h3v-2z"/>
    </>}
    {tool === 'merge' && <>
      <rect width="32" height="40" x="9" y="6" rx="6" transform="rotate(-12 25 26)" fill={back}/>
      <path d="M15 16a6 6 0 0 1 6-6h15l12 12v23a6 6 0 0 1-6 6H21a6 6 0 0 1-6-6z" fill={fill}/>
      <path d="M36 10v7a5 5 0 0 0 5 5h7z" fill="#ffccca"/>
      <text x="31.5" y="40" fontSize="12.4" fontWeight="850" letterSpacing="-.6" textAnchor="middle" fill="white" direction="ltr" fontFamily="Manrope, sans-serif">PDF</text>
    </>}
    {tool === 'video' && <>
      <path d="M32 26l15-9c3.8-2.2 5.5-.3 5.5 3v18c0 3.3-2 5-5.5 3l-15-9z" fill={fill}/>
      <rect x="3" y="12" width="36.5" height="34" rx="9" fill={fill}/>
      <path d="M17 23c0-1.6 1.3-2.4 2.8-1.5l9.2 6c1.3.9 1.3 2.1 0 3l-9.2 6c-1.5.9-2.8.1-2.8-1.5z" fill="white"/>
    </>}
    {tool === 'audio' && <>
      <path d="M11 23v10M5 26v4M17 20v7" stroke={start} strokeWidth="3.1" strokeLinecap="round"/>
      <path fill={fill} d="M22 16q0-4 4-5L46 7q5-1 5 4v24c0 5-5 8-10 8-4 0-7.4-2.6-7.4-6.3 0-4.7 6.2-8 12-7.5V18l-18.3 4v20c0 5.1-4.4 8.5-10 8.5-4.4 0-7.5-2.7-7.5-6.4 0-4.6 6.2-8.3 12.2-7.5z"/>
    </>}
    {tool === 'ocr' && <>
      <rect x="10" y="11" width="36" height="35" rx="8" fill={back} opacity=".55"/>
      <path d="M6 20v-6a7 7 0 0 1 7-7h7m16 0h7a7 7 0 0 1 7 7v6m0 16v6a7 7 0 0 1-7 7h-7m-16 0h-7a7 7 0 0 1-7-7v-6" stroke={fill} strokeWidth="4.4" strokeLinecap="round"/>
      <path d="M17 24v-3.5q0-2.5 2.5-2.5h17q2.5 0 2.5 2.5V24M28 19v19m-4.4.5h8.8" stroke={fill} strokeWidth="4.4" strokeLinejoin="round" strokeLinecap="round"/>
    </>}
  </svg>
}

export function fileColor(ext: string) {
  return ({ pdf: '#f04a55', doc: '#3377ed', docx: '#3377ed', xlsx: '#15ad79', image: '#13b982', video: '#8957ef', audio: '#fb9130', archive: '#d99b17' } as Record<string, string>)[ext] ||
    ({ image: '#12b384', video: '#8756ee', audio: '#ed8922', archive: '#d99b17' } as Record<string, string>)[group(ext)] || '#367af1'
}
export function FileGlyph({ ext, size = 38 }: {ext: string; size?: number}) {
  const color = fileColor(ext)
  return <svg width={size * .88} height={size} viewBox="0 0 36 41" fill="none" aria-hidden="true" className="shrink-0">
    <path d="M3 5c0-2.2 2-4 4-4h15l11 11v23a4.7 4.7 0 0 1-5 5H7a4.4 4.4 0 0 1-4-5z" fill={color} fillOpacity=".13"/>
    <path d="M22 1v7.2a4 4 0 0 0 4 4h7z" fill={color} opacity=".48"/>
    <rect x=".7" y="19" width="32" height="15" rx="3.5" fill={color}/>
    <text fontFamily="Manrope, sans-serif" fontWeight="850" fontSize={ext.length > 3 ? 8.5 : 10} fill="white" textAnchor="middle" x="16.6" y="30" direction="ltr">{ext.toUpperCase().slice(0, 5) || '?'}</text>
  </svg>
}

export function FolderArt() {
  return <div className="folder-art" aria-hidden="true">
    <img alt="" width="222" height="156" src="./art/folder.webp" draggable="false"/>
    <svg viewBox="0 0 320 160" className="glints" fill="currentColor">
      <path d="M42 25q1 11 10 12-9 2-10 12-1-10-10-12 9-1 10-12"/>
      <path d="M276 91q1 10 10 11-9 2-10 11-2-9-10-11 8-1 10-11"/>
      <path opacity=".52" d="M244 5q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8"/>
      <circle cx="64" cy="98" r="3.7" opacity=".46"/><circle cx="285" cy="51" r="2.7" opacity=".63"/>
      <circle cx="13" cy="78" r="2" opacity=".7"/><circle cx="230" cy="145" r="1.8" opacity=".7"/>
    </svg>
  </div>
}