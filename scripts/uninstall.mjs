import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Never recursively delete an install directory that may contain a user's files.
function list(dir) {
  const commands = []
  for (const entry of readdirSync(join('artifacts/win-x64', dir), { withFileTypes:true })) {
    const name = join(dir, entry.name)
    const path = '$INSTDIR\\' + name.replaceAll('/', '\\').replaceAll('$', '$$$$')
    if (entry.isDirectory()) commands.push(...list(name), `RMDir "${path}"`)
    else commands.push(`Delete "${path}"`)
  }
  return commands
}
writeFileSync('artifacts/uninstall.nsh', list('').join('\r\n') + '\r\n')