export function keyNameFromCode(code:string){
  if(code==='Space')return 'Space'
  if(/^Key[A-Z]$/.test(code))return code.slice(3)
  if(/^Digit[0-9]$/.test(code))return code.slice(5)
  if(/^Numpad[0-9]$/.test(code))return code.slice(6)
  if(code==='NumpadEnter')return 'Enter'
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(code))return code.slice(5)
  if(['Escape','Backspace','Tab','Enter'].includes(code))return code
  if(/^F(?:[1-9]|1[0-2])$/.test(code))return code
  return ''
}
export function bindingFromEvent(event:KeyboardEvent){
  const key=keyNameFromCode(event.code)
  if(!key||['Control','Alt','Shift','Meta'].includes(event.key))return ''
  const modifiers=[event.ctrlKey?'Ctrl':'',event.altKey?'Alt':'',event.shiftKey?'Shift':'',event.metaKey?'Meta':''].filter(Boolean)
  return modifiers.length?`${modifiers.join('+')}+${key}`:''
}
export function editingTarget(target:EventTarget|null){
  return target instanceof HTMLElement&&(target.isContentEditable||target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement||target instanceof HTMLSelectElement)
}
