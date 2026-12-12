import { parse as parseToml, stringify as stringifyToml } from 'smol-toml'
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'
import { load } from './processing'
import { textToPDF } from './pdf'

const scalar = (value: unknown) => value == null ? '' : typeof value === 'string' ? value :
  typeof value === 'object' ? JSON.stringify(value) : String(value)
const escapeXml = (value: unknown) => scalar(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
const validName = (name: string) => {
  const safe = name.replace(/[^A-Za-z0-9_.:-]/g,'_')
  return /^[A-Za-z_]/.test(safe) ? safe : `field_${safe}`
}

export function parseDelimited(source: string, delimiter = ','): Record<string, string>[] {
  const text = source.replace(/^\uFEFF/,'')
  const matrix: string[][] = []
  let row: string[] = [], field = '', quoted = false
  for (let i=0;i<text.length;i++) {
    const ch=text[i]
    if (quoted) {
      if (ch === '"' && text[i+1] === '"') {field+='"';i++}
      else if (ch === '"') quoted=false
      else field+=ch
    } else if (ch === '"' && field.length === 0) quoted=true
    else if (ch === delimiter) {row.push(field);field=''}
    else if (ch === '\n' || ch === '\r') {
      row.push(field);field=''
      if (row.some(cell=>cell.length)) matrix.push(row)
      row=[]
      if (ch === '\r' && text[i+1] === '\n') i++
    } else field+=ch
  }
  if (field.length || row.length) {row.push(field);if(row.some(cell=>cell.length))matrix.push(row)}
  if (!matrix.length) return []
  const header = matrix[0].map((name,i)=>name.trim() || `Column${i+1}`)
  return matrix.slice(1).map(values=>Object.fromEntries(header.map((name,i)=>[name,values[i] ?? ''])))
}

export function stringifyDelimited(value: unknown, delimiter = ',') {
  const rows = tableRows(value)
  if (!rows.length) return ''
  const headers = [...new Set(rows.flatMap(row=>Object.keys(row)))]
  const quote = (cell: unknown) => {
    const text=scalar(cell)
    return text.includes(delimiter) || /["\r\n]/.test(text) ? `"${text.replace(/"/g,'""')}"` : text
  }
  return [headers,...rows.map(row=>headers.map(key=>scalar(row[key])))].map(line=>line.map(quote).join(delimiter)).join('\r\n')
}

function xmlValue(element: Element): unknown {
  const children=Array.from(element.children)
  const attrs=Array.from(element.attributes)
  const text=Array.from(element.childNodes).filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent||'').join('').trim()
  if (!children.length && !attrs.length) return text
  const result: Record<string,unknown> = {}
  for (const attr of attrs) result[`@${attr.name}`]=attr.value
  if (text) result['#text']=text
  for (const child of children) {
    const key=child.localName || child.tagName
    const value=xmlValue(child)
    if (key in result) result[key]=Array.isArray(result[key]) ? [...result[key] as unknown[],value] : [result[key],value]
    else result[key]=value
  }
  return result
}
function parseXml(source: string) {
  const doc=new DOMParser().parseFromString(source,'application/xml')
  if (!doc.documentElement || doc.getElementsByTagName('parsererror').length) throw new Error('ملف XML غير صالح.')
  return {[doc.documentElement.localName || 'root']:xmlValue(doc.documentElement)}
}
function xmlElement(name: string, value: unknown): string {
  const tag=validName(name)
  if (Array.isArray(value)) return value.map(item=>xmlElement(tag,item)).join('')
  if (value && typeof value === 'object') {
    const object=value as Record<string,unknown>
    const attrs=Object.entries(object).filter(([key])=>key.startsWith('@')).map(([key,val])=>` ${validName(key.slice(1))}="${escapeXml(val)}"`).join('')
    const text=object['#text'] == null ? '' : escapeXml(object['#text'])
    const children=Object.entries(object).filter(([key])=>!key.startsWith('@') && key !== '#text').map(([key,val])=>xmlElement(key,val)).join('')
    return `<${tag}${attrs}>${text}${children}</${tag}>`
  }
  return `<${tag}>${escapeXml(value)}</${tag}>`
}
function stringifyXml(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return `<?xml version="1.0" encoding="UTF-8"?>\n${xmlElement('root',value)}`
  const entries=Object.entries(value as Record<string,unknown>)
  if (entries.length === 1) return `<?xml version="1.0" encoding="UTF-8"?>\n${xmlElement(entries[0][0],entries[0][1])}`
  return `<?xml version="1.0" encoding="UTF-8"?>\n${xmlElement('root',value)}`
}

function unescapeVcard(value: string) {return value.replace(/\\[nN]/g,'\n').replace(/\\([,;\\])/g,'$1')}
function escapeVcard(value: unknown) {return scalar(value).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/([,;])/g,'\\$1')}
function parseVcard(text: string) {
  const lines=text.replace(/^\uFEFF/,'').replace(/\r\n[ \t]|\n[ \t]/g,'').split(/\r?\n/)
  const cards: Record<string,unknown>[]=[]
  let card: Record<string,unknown>|undefined
  const fields: Record<string,string>={FN:'fullName',N:'name',ORG:'organization',TITLE:'title',BDAY:'birthday',NOTE:'note',URL:'url',EMAIL:'email',TEL:'telephone',ADR:'address'}
  for (const line of lines) {
    if (/^BEGIN:VCARD/i.test(line)) {card={};continue}
    if (/^END:VCARD/i.test(line)) {if(card)cards.push(card);card=undefined;continue}
    if (!card) continue
    const colon=line.indexOf(':')
    if (colon<1) continue
    const key=line.slice(0,colon).split(';')[0].toUpperCase()
    const name=fields[key]
    if (!name) continue
    const value=unescapeVcard(line.slice(colon+1))
    if (name in card) card[name]=Array.isArray(card[name])?[...card[name] as unknown[],value]:[card[name],value]
    else card[name]=value
  }
  if (!cards.length) throw new Error('لم يتم العثور على بطاقة vCard صالحة.')
  return cards
}
function stringifyVcard(value: unknown) {
  const cards=Array.isArray(value)?value:tableRows(value)
  if (!cards.length) throw new Error('لا توجد سجلات لتحويلها إلى vCard.')
  const map: Record<string,string>={fullName:'FN',name:'N',organization:'ORG',title:'TITLE',birthday:'BDAY',note:'NOTE',url:'URL',email:'EMAIL',telephone:'TEL',address:'ADR'}
  return cards.map(card=>{
    const rows=['BEGIN:VCARD','VERSION:4.0']
    for (const [key,field] of Object.entries(map)) {
      const val=card[key]
      for (const item of Array.isArray(val)?val:val==null?[]:[val]) rows.push(`${field}:${escapeVcard(item)}`)
    }
    if (!rows.some(row=>row.startsWith('FN:'))) rows.push('FN:Contact')
    rows.push('END:VCARD')
    return rows.join('\r\n')
  }).join('\r\n')+'\r\n'
}

function tableRows(value: unknown): Record<string,unknown>[] {
  if (Array.isArray(value)) return value.map(item=>item && typeof item==='object' && !Array.isArray(item) ? item as Record<string,unknown> : {value:item})
  if (value && typeof value==='object') return [value as Record<string,unknown>]
  return value == null ? [] : [{value}]
}
function rowsFromText(text: string, ext: string): unknown {
  if (ext === 'json') return JSON.parse(text)
  if (ext === 'jsonl') return text.split(/\r?\n/).filter(line=>line.trim()).map(line=>JSON.parse(line))
  if (ext === 'yaml' || ext === 'yml') return parseYaml(text)
  if (ext === 'toml') return parseToml(text)
  if (ext === 'xml') return parseXml(text)
  if (ext === 'csv') return parseDelimited(text,',')
  if (ext === 'tsv') return parseDelimited(text,'\t')
  if (ext === 'vcf') return parseVcard(text)
  throw new Error('صيغة بيانات غير مدعومة.')
}
async function spreadsheetRows(file: File) {
  const lib=await load<typeof import('@e965/xlsx')>('xlsx.mjs')
  lib.set_cptable(await load('cpexcel.full.mjs'))
  const book=lib.read(await file.arrayBuffer(),{type:'array',cellDates:true})
  const sheet=book.Sheets[book.SheetNames[0]]
  if (!sheet) throw new Error('لا يحتوي جدول البيانات على ورقة.')
  return lib.utils.sheet_to_json(sheet,{defval:null}) as Record<string,unknown>[]
}
async function spreadsheetBlob(value: unknown, target: string): Promise<Blob> {
  const lib=await load<typeof import('@e965/xlsx')>('xlsx.mjs')
  lib.set_cptable(await load('cpexcel.full.mjs'))
  const book=lib.utils.book_new()
  lib.utils.book_append_sheet(book,lib.utils.json_to_sheet(tableRows(value)), 'Data')
  const output=lib.write(book,{bookType:target as import('@e965/xlsx').BookType,type:'array',compression:true})
  return new Blob([output as ArrayBuffer],{type:'application/octet-stream'})
}
function htmlTable(value: unknown) {
  const rows=tableRows(value), headers=[...new Set(rows.flatMap(row=>Object.keys(row)))]
  return `<!doctype html><meta charset="utf-8"><table><thead><tr>${headers.map(key=>`<th>${escapeXml(key)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${headers.map(key=>`<td>${escapeXml(row[key])}</td>`).join('')}</tr>`).join('')}</tbody></table>`
}

export async function structuredFile(file: File, ext: string, to: string, signal?: AbortSignal): Promise<Blob> {
  signal?.throwIfAborted()
  const value=['xlsx','xls','xlsb','xlsm','ods','dif','dbf','slk','numbers','fods','xlt','xltx','xltm','prn'].includes(ext)
    ? await spreadsheetRows(file)
    : rowsFromText(await file.text(),ext)
  signal?.throwIfAborted()
  if (['xlsx','xls','xlsb','ods'].includes(to)) return spreadsheetBlob(value,to)
  if (to==='csv' || to==='tsv') return new Blob(['\uFEFF',stringifyDelimited(value,to==='csv'?',':'\t')],{type:to==='csv'?'text/csv;charset=utf-8':'text/tab-separated-values;charset=utf-8'})
  if (to==='json') return new Blob([JSON.stringify(value,null,2)],{type:'application/json;charset=utf-8'})
  if (to==='jsonl') return new Blob([(Array.isArray(value)?value:[value]).map(row=>JSON.stringify(row)).join('\n')+'\n'],{type:'application/x-ndjson;charset=utf-8'})
  if (to==='yaml' || to==='yml') return new Blob([stringifyYaml(value)],{type:'application/yaml;charset=utf-8'})
  if (to==='toml') {
    const object=Array.isArray(value)?{items:value}:value && typeof value==='object'?value:{value}
    return new Blob([stringifyToml(object as Record<string,unknown>)],{type:'application/toml;charset=utf-8'})
  }
  if (to==='xml') return new Blob([stringifyXml(value)],{type:'application/xml;charset=utf-8'})
  if (to==='vcf') return new Blob([stringifyVcard(value)],{type:'text/vcard;charset=utf-8'})
  if (to==='html') return new Blob([htmlTable(value)],{type:'text/html;charset=utf-8'})
  if (to==='txt') return new Blob([JSON.stringify(value,null,2)],{type:'text/plain;charset=utf-8'})
  if (to==='pdf') return textToPDF(stringifyDelimited(value),signal)
  throw new Error('صيغة البيانات المطلوبة غير مدعومة.')
}

export async function readStructuredText(file: File, ext: string) {
  const value=rowsFromText(await file.text(),ext)
  return JSON.stringify(value,null,2)
}
