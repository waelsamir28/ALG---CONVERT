import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import { basename } from 'node:path'

// Keep the large codecs out of the initial bundle. All runtime imports are local.
const root = 'public/engines'
rmSync(root, {recursive: true, force: true})
mkdirSync(root, { recursive: true })
function copy(name, dest = basename(name)) {
  cpSync(`node_modules/${name}`, `${root}/${dest}`, {
    recursive: true, filter: path => !/\.(map|d\.ts|d\.mts)$/.test(path),
  })
}
copy('@imagemagick/magick-wasm/dist/index.js', 'magick.js')
copy('@imagemagick/magick-wasm/dist/x86/magick.wasm')
copy('@ffmpeg/core/dist/esm', 'ffmpeg')
copy('7z-wasm/7zz.es6.js', '7zz.js')
copy('7z-wasm/7zz.wasm')
copy('libraw-wasm/dist', 'libraw')
copy('@mssio/qpdf-wasm/dist', 'qpdf')
copy('@mlightcad/libredwg-web/dist/libredwg-web.js', 'cad/dwg.js')
copy('@mlightcad/libredwg-web/wasm/libredwg-web.js', 'wasm/libredwg-web.js')
copy('@mlightcad/libredwg-web/wasm/libredwg-web.wasm')
copy('fonteditor-core/woff2/woff2.wasm')
copy('pdf-lib/dist/pdf-lib.esm.min.js', 'pdf-lib.js')
copy('pdfjs-dist/build/pdf.min.mjs')
copy('pdfjs-dist/build/pdf.worker.min.mjs')
copy('pdfjs-dist/standard_fonts')
copy('pdfjs-dist/cmaps')
copy('@e965/xlsx/xlsx.mjs')
copy('@e965/xlsx/dist/cpexcel.full.mjs')
copy('fflate/esm/browser.js', 'fflate.js')
copy('tesseract.js/dist/worker.min.js')
for (const file of readdirSync('node_modules/tesseract.js-core')) {
  if (file.endsWith('.wasm.js')) copy('tesseract.js-core/' + file)
}
for (const lang of ['ara', 'eng']) copy(`@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`)

for (const [name, pkg] of Object.entries({
  heif: 'libheif-js/wasm-bundle.js', fonts: 'fonteditor-core', trace: 'imagetracerjs', mobi: '@lingo-reader/mobi-parser', dxf: 'dxf',
})) {
  await build({ entryPoints: [pkg], outfile: `${root}/${name}.js`, platform: 'browser',
    bundle: true, format: 'esm', minify: true, external: ['fs', 'path', 'crypto', 'url', 'module'] })
}

const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'))
const notices = []
for (const name of [...Object.keys(dependencies), 'tesseract.js-core']) {
  const pkg = `node_modules/${name}`
  const info = JSON.parse(readFileSync(`${pkg}/package.json`, 'utf8'))
  notices.push(`${name} ${info.version} | ${info.license} | ${info.repository?.url || info.homepage || ''}`)
  for (const file of readdirSync(pkg)) {
    if (/^(license|licence|notice|unrarlicense|third_party_notices)(\.(txt|md))?$/i.test(file) && existsSync(`${pkg}/${file}`)) {
      notices.push(readFileSync(`${pkg}/${file}`, 'utf8'))
    }
  }
}
writeFileSync(`${root}/licenses.txt`, notices.join('\n\n'))
console.log('Prepared offline conversion engines in', root)