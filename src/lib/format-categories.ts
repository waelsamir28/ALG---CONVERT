import { groupTitles, groups, normalize, outputChoices } from './formats'

export type FormatCategory = {id:string;title:string;formats:string[];visible:boolean;custom?:boolean}
export const formatOptions = Array.from(new Set([...Object.values(groups).flat(),...outputChoices])).sort((a,b)=>a.localeCompare(b))
export const defaultFormatCategories: FormatCategory[] = Object.entries(groups).map(([id,formats])=>({
  id,title:groupTitles[id] || id,formats:[...new Set(formats.map(normalize))],visible:true,
}))
export function restoreFormatCategories(saved: unknown): FormatCategory[] {
  if (!Array.isArray(saved)) return defaultFormatCategories.map(category=>({...category,formats:[...category.formats]}))
  const rows=saved.flatMap((value):FormatCategory[]=>{
    if(!value||typeof value!=='object')return []
    const row=value as Partial<FormatCategory>
    if(typeof row.id!=='string'||typeof row.title!=='string'||!row.title.trim())return []
    const known=defaultFormatCategories.find(item=>item.id===row.id)
    const selected=Array.isArray(row.formats)?row.formats.filter((item):item is string=>typeof item==='string').map(normalize).filter(item=>formatOptions.includes(item)):[]
    const formats=Array.isArray(row.formats)?[...new Set(selected)]:known?[...known.formats]:[]
    return [{id:row.id,title:row.title.trim().slice(0,42),formats,visible:row.visible!==false,custom:!known}]
  })
  const present=new Set(rows.map(row=>row.id))
  const missing=defaultFormatCategories.filter(row=>!present.has(row.id)).map(row=>({...row,formats:[...row.formats]}))
  const custom=rows.filter(row=>row.custom)
  const builtins=rows.filter(row=>!row.custom)
  return [...builtins,...missing,...custom].slice(0,48)
}
