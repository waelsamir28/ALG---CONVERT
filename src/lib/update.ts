const api='https://api.github.com/repos/waelsamir28/ALG---CONVERT/releases/latest'
const current=[2,0,0]
export async function latestRelease(signal?:AbortSignal) {
  const response=await fetch(api,{headers:{Accept:'application/vnd.github+json'},cache:'no-store',signal})
  if(response.status===404)return undefined
  if(!response.ok)throw new Error('تعذّر التحقق من التحديثات. جرّب عند الاتصال بالإنترنت.')
  const data=await response.json() as {tag_name?:unknown}
  if(typeof data.tag_name!=='string'||!/^v?\d+(\.\d+){1,2}$/.test(data.tag_name))throw new Error('إصدار GitHub غير معروف.')
  const version=data.tag_name.replace(/^v/,'').split('.').map(Number)
  const newer=version.some((part,index)=>part>(current[index]||0)&&version.slice(0,index).every((previous,i)=>previous===current[i]))
  return {tag:data.tag_name,newer}
}
