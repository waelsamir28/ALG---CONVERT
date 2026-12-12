export const subtitleFormats=['srt','ass','ssa','vtt','smi','lrc','ttml'] as const
export type SubtitleFormat=typeof subtitleFormats[number]
type Cue={start:number;end:number;text:string;id?:string}

const clock=(value:string) => {
  const match=value.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/)
  if(!match)return NaN
  const hours=Number(match[1]||0), minutes=Number(match[2]), seconds=Number(match[3]), millis=Number(match[4].padEnd(3,'0').slice(0,3))
  return ((hours*60+minutes)*60+seconds)*1000+millis
}
const stamp=(ms:number,decimal='.')=>{
  ms=Math.max(0,Math.round(ms))
  const hours=Math.floor(ms/3600000), minutes=Math.floor(ms/60000)%60, seconds=Math.floor(ms/1000)%60, millis=ms%1000
  return `${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}${decimal}${String(millis).padStart(3,'0')}`
}
const assClock=(ms:number)=>{
  ms=Math.max(0,Math.round(ms/10)*10)
  const hours=Math.floor(ms/3600000), minutes=Math.floor(ms/60000)%60, seconds=Math.floor(ms/1000)%60, centis=Math.floor(ms/10)%100
  return `${hours}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}.${String(centis).padStart(2,'0')}`
}
const plain=(value:string)=>value.replace(/<br\s*\/?\s*>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').trim()
function parseTimed(text:string):Cue[] {
  const cues:Cue[]=[]
  for(const block of text.replace(/^\uFEFF/,'').replace(/\r/g,'').split(/\n\s*\n/)){
    const lines=block.split('\n').map(line=>line.trimEnd())
    const marker=lines.findIndex(line=>line.includes('-->'))
    if(marker<0)continue
    const [left,rightRaw]=lines[marker].split('-->')
    const endToken=rightRaw.trim().split(/\s+/)[0]
    const start=clock(left),end=clock(endToken)
    const body=lines.slice(marker+1).join('\n').trim()
    if(Number.isFinite(start)&&Number.isFinite(end)&&end>=start&&body)cues.push({start,end,text:body,id:marker>0?lines[marker-1].trim():undefined})
  }
  return cues
}
function parseAss(text:string):Cue[] {
  const lines=text.replace(/^\uFEFF/,'').replace(/\r/g,'').split('\n')
  let format=['Layer','Start','End','Style','Name','MarginL','MarginR','MarginV','Effect','Text']
  const cues:Cue[]=[]
  for(const raw of lines){
    const line=raw.trim()
    if(/^Format:/i.test(line)&&format.length>0)format=line.slice(line.indexOf(':')+1).split(',').map(s=>s.trim())
    if(!/^Dialogue:/i.test(line))continue
    const parts=line.slice(line.indexOf(':')+1).split(',')
    if(parts.length<format.length)continue
    const row:Record<string,string>={}
    for(let i=0;i<format.length-1;i++)row[format[i].toLowerCase()]=parts.shift()||''
    row[format[format.length-1].toLowerCase()]=parts.join(',')
    const start=clock(row.start.replace(/\.(\d{2})$/,'.$1'+'0')),end=clock(row.end.replace(/\.(\d{2})$/,'.$1'+'0'))
    const body=(row.text||'').replace(/\{[^}]*\}/g,'').replace(/\\[Nn]/g,'\n').replace(/\\h/g,' ').trim()
    if(Number.isFinite(start)&&Number.isFinite(end)&&end>=start&&body)cues.push({start,end,text:body,id:row.name||undefined})
  }
  return cues
}
function ttmlMillis(value:string) {
  const text=value.trim()
  if(/^\d+(?:\.\d+)?ms$/.test(text))return Number(text.slice(0,-2))
  if(/^\d+(?:\.\d+)?s$/.test(text))return Number(text.slice(0,-1))*1000
  if(/^\d+(?:\.\d+)?m$/.test(text))return Number(text.slice(0,-1))*60000
  if(/^\d+(?:\.\d+)?h$/.test(text))return Number(text.slice(0,-1))*3600000
  if(/^\d+(?:\.\d+)?$/.test(text))return Number(text)*1000
  return clock(text)
}
function parseTtml(source:string):Cue[] {
  const doc=new DOMParser().parseFromString(source,'application/xml')
  if(doc.getElementsByTagName('parsererror').length)throw new Error('ملف TTML غير صالح.')
  return Array.from(doc.getElementsByTagNameNS('*','p')).flatMap(node=>{
    const begin=node.getAttribute('begin')||node.getAttribute('start')||'', endValue=node.getAttribute('end')||''
    const start=ttmlMillis(begin),duration=ttmlMillis(node.getAttribute('dur')||''),end=endValue?ttmlMillis(endValue):start+duration
    const text=plain(node.innerHTML)
    return Number.isFinite(start)&&Number.isFinite(end)&&end>=start&&text?[{start,end,text}]:[]
  })
}
function parseSmi(source:string):Cue[] {
  const doc=new DOMParser().parseFromString(source,'text/html')
  const syncs=Array.from(doc.querySelectorAll('sync'))
  return syncs.flatMap((node,index)=>{
    const start=Number(node.getAttribute('start'))
    const next=Number(syncs[index+1]?.getAttribute('start'))
    const text=Array.from(node.querySelectorAll('p')).map(p=>plain(p.innerHTML)).filter(Boolean).join('\n')
    return Number.isFinite(start)&&text?[{start,end:Number.isFinite(next)?Math.max(start,next):start+4000,text}]:[]
  })
}
function parseLrc(source:string):Cue[] {
  const cues:{start:number;text:string}[]=[]
  let offset=0
  for(const line of source.replace(/^\uFEFF/,'').split(/\r?\n/)){
    const offsetMatch=line.match(/^\[offset:([+-]?\d+)\]/i)
    if(offsetMatch){offset=Number(offsetMatch[1]);continue}
    const tags=[...line.matchAll(/\[(\d{1,3}):(\d{2}(?:\.\d{1,3})?)\]/g)]
    if(!tags.length)continue
    const text=line.replace(/\[[^\]]*\]/g,'').trim()
    if(!text)continue
    for(const tag of tags){const start=(Number(tag[1])*60+Number(tag[2]))*1000+offset;if(start>=0)cues.push({start,text})}
  }
  cues.sort((a,b)=>a.start-b.start)
  return cues.map((cue,index)=>({start:cue.start,end:cues[index+1]?.start||cue.start+4000,text:cue.text}))
}
function parse(source:string,ext:string):Cue[] {
  if(ext==='srt'||ext==='vtt')return parseTimed(source.replace(/^WEBVTT[^\n]*\n/i,''))
  if(ext==='ass'||ext==='ssa')return parseAss(source)
  if(ext==='ttml')return parseTtml(source)
  if(ext==='smi')return parseSmi(source)
  if(ext==='lrc')return parseLrc(source)
  throw new Error('صيغة ترجمة غير مدعومة.')
}
function escapeXml(value:string){return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function format(cues:Cue[],to:string) {
  if(to==='json')return JSON.stringify(cues,null,2)
  if(to==='txt')return cues.map(c=>c.text).join('\n\n')
  if(to==='srt'||to==='vtt'){
    const blocks=cues.map((cue,index)=>`${to==='srt'?`${index+1}\n`:''}${stamp(cue.start,to==='srt'?',':'.')} --> ${stamp(cue.end,to==='srt'?',':'.')}\n${cue.text}`)
    return `${to==='vtt'?'WEBVTT\n\n':''}${blocks.join('\n\n')}\n`
  }
  if(to==='ass'||to==='ssa'){
    const dialogues=cues.map(c=>`Dialogue: 0,${assClock(c.start)},${assClock(c.end)},Default,,0,0,0,,${c.text.replace(/\r?\n/g,'\\N')}`)
    return `[Script Info]\nTitle: ALG-CONVERT\nScriptType: v4.00+\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,20,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,0,0,1,2,0,2,10,10,10,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${dialogues.join('\n')}\n`
  }
  if(to==='ttml')return `<?xml version="1.0" encoding="UTF-8"?><tt xmlns="http://www.w3.org/ns/ttml"><body><div>${cues.map(c=>`<p begin="${stamp(c.start,'.')}" end="${stamp(c.end,'.')}">${escapeXml(c.text).replace(/\n/g,'<br/>')}</p>`).join('')}</div></body></tt>`
  if(to==='smi')return `<SAMI><HEAD><STYLE><!-- P { font-family: Arial; } --></STYLE></HEAD><BODY>${cues.map(c=>`<SYNC Start="${c.start}"><P>${escapeXml(c.text).replace(/\n/g,'<br>')}&nbsp;</P></SYNC><SYNC Start="${c.end}"><P>&nbsp;</P></SYNC>`).join('\n')}</BODY></SAMI>`
  if(to==='lrc')return cues.map(c=>`[${String(Math.floor(c.start/60000)).padStart(2,'0')}:${((c.start%60000)/1000).toFixed(2).padStart(5,'0')}]${c.text.replace(/\r?\n/g,' ')}`).join('\n')+'\n'
  throw new Error('صيغة الترجمة المطلوبة غير مدعومة.')
}
export async function subtitleFile(file:File,ext:string,to:string):Promise<Blob> {
  if(!subtitleFormats.includes(to as SubtitleFormat)&&!['txt','json'].includes(to))throw new Error('صيغة الترجمة المطلوبة غير مدعومة.')
  return new Blob([format(parse(await file.text(),ext),to)],{type:to==='json'?'application/json;charset=utf-8':to==='ttml'||to==='smi'?'application/xml;charset=utf-8':'text/plain;charset=utf-8'})
}
