import PostalMime from 'postal-mime'
import { zipSync, strToU8 } from 'fflate'
import { sanitize } from './formats'
import { textToPDF } from './pdf'
import { blobOf } from './processing'

const escape = (text: string) => text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
function safeHtml(source:string){
  const doc=new DOMParser().parseFromString(source,'text/html')
  doc.querySelectorAll('script,style,link,iframe,frame,object,embed,form,base,meta,svg,math').forEach(node=>node.remove())
  for(const element of Array.from(doc.body.querySelectorAll('*'))){
    for(const attribute of Array.from(element.attributes)){
      const name=attribute.name.toLowerCase(),value=attribute.value.trim()
      if(name.startsWith('on')||['srcdoc','action','formaction','style','srcset','background','ping','xml:base'].includes(name)){element.removeAttribute(attribute.name);continue}
      if(['src','href','xlink:href','poster'].includes(name)){
        const localImage=name==='src'&&/^data:image\/(?:png|gif|jpe?g|webp);base64,/i.test(value)
        const localLink=name==='href'&&(/^(?:mailto:|#)/i.test(value))
        if(!localImage&&!localLink)element.removeAttribute(attribute.name)
      }
    }
  }
  return doc.body.innerHTML
}
function textFromHtml(source:string){
  const doc=new DOMParser().parseFromString(source,'text/html')
  doc.querySelectorAll('script,style,head,noscript').forEach(node=>node.remove())
  return (doc.body.textContent||'').replace(/\s+/g,' ').trim()
}

export async function convertEmail(file: File, to: string, signal?: AbortSignal): Promise<Blob> {
  signal?.throwIfAborted()
  const email=await PostalMime.parse(await file.arrayBuffer(),{rfc822Attachments:true})
  signal?.throwIfAborted()
  if (to==='zip') {
    if (!email.attachments.length) throw new Error('لا توجد مرفقات في رسالة البريد.')
    const entries: Record<string,Uint8Array> = Object.create(null),used=new Set<string>()
    for (const [index,attachment] of email.attachments.entries()) {
      const original=attachment.filename || `attachment-${index+1}`
      let name=sanitize(original), candidate=name, suffix=2
      while (used.has(candidate.toLowerCase())) candidate=`${name.replace(/\.[^.]+$/,'')} (${suffix++})${name.match(/\.[^.]+$/)?.[0]||''}`
      used.add(candidate.toLowerCase())
      entries[candidate]=typeof attachment.content==='string' ? strToU8(attachment.content) : attachment.content instanceof Uint8Array ? attachment.content : new Uint8Array(attachment.content)
    }
    return blobOf(zipSync(entries,{level:1}),'application/zip')
  }
  const text=email.text || (email.html?textFromHtml(email.html):'')
  if (to==='txt') return new Blob([text],{type:'text/plain;charset=utf-8'})
  if (to==='pdf') return textToPDF(text || email.subject || 'Email',signal)
  if (to==='html') {
    const body=email.html ? safeHtml(email.html) : `<pre dir="auto">${escape(text)}</pre>`
    return new Blob([`<!doctype html><meta charset="utf-8"><title>${escape(email.subject||'Email')}</title><main>${body}</main>`],{type:'text/html;charset=utf-8'})
  }
  if (to==='json') {
    const headers=Object.fromEntries(email.headers.map(header=>[header.key,header.value]))
    const summary={headers,subject:email.subject,from:email.from,to:email.to,cc:email.cc,date:email.date,text:email.text,html:email.html,
      attachments:email.attachments.map(({filename,mimeType,disposition,related})=>({filename,mimeType,disposition,related}))}
    return new Blob([JSON.stringify(summary,null,2)],{type:'application/json;charset=utf-8'})
  }
  throw new Error('صيغة البريد المطلوبة غير مدعومة.')
}
