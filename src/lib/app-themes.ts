export const appThemes = [
  {id:'ocean',name:'أزرق ملكي',color:'#2b65ee'},
  {id:'emerald',name:'زمردي',color:'#0b9f7c'},
  {id:'violet',name:'بنفسجي',color:'#7656d9'},
  {id:'rose',name:'وردي',color:'#d94f7d'},
  {id:'amber',name:'ذهبي',color:'#bd7918'},
  {id:'slate',name:'رمادي مزرق',color:'#536b88'},
] as const

export type AppThemeId = typeof appThemes[number]['id']

export function restoreAppTheme(value: unknown): AppThemeId {
  return appThemes.some(theme => theme.id === value) ? value as AppThemeId : 'ocean'
}
