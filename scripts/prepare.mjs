import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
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
// Copy only the two pinned model files, not the third-party application or its CDN loader.
copy('@rmbg/model-u2netp/u2netp.onnx')
copy('webgpu-video-upscaler/models/general-x4v3.fp32.onnx')
for (const file of ['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']) {
  copy(`onnxruntime-web/dist/${file}`)
}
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
copy('marked/lib/marked.esm.js', 'marked.js')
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
  heif: 'libheif-js/wasm-bundle.js', fonts: 'fonteditor-core', trace: 'imagetracerjs', mobi: '@lingo-reader/mobi-parser', dxf: 'dxf', model3d: 'src/lib/model3d-engine.ts',
})) {
  await build({ entryPoints: [pkg], outfile: `${root}/${name}.js`, platform: 'browser',
    bundle: true, format: 'esm', minify: true, external: ['fs', 'path', 'crypto', 'url', 'module'] })
}

const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'))
const notices = ['U²-Netp | https://github.com/xuebinqin/U-2-Net | Apache-2.0', readFileSync('licenses/U-2-Net.txt','utf8')]
for (const name of [...Object.keys(dependencies), 'tesseract.js-core']) {
  const pkg = `node_modules/${name}`
  const info = JSON.parse(readFileSync(`${pkg}/package.json`, 'utf8'))
  notices.push(`${name} ${info.version} | ${info.license || 'see model license'} | ${info.repository?.url || info.homepage || ''}`)
  for (const file of readdirSync(pkg)) {
    if (/^(license|licence|notice|unrarlicense|third_party_notices)(\.(txt|md))?$/i.test(file) && existsSync(`${pkg}/${file}`)) {
      notices.push(readFileSync(`${pkg}/${file}`, 'utf8'))
    }
  }
}
writeFileSync(`${root}/licenses.txt`, notices.join('\n\n'))
const assets = {}
function measure(directory, prefix = '') {
  for (const name of readdirSync(`${root}/${directory}`)) {
    const relative = [prefix, name].filter(Boolean).join('/')
    const path = `${root}/${directory}/${name}`
    const info = statSync(path)
    if (info.isDirectory()) measure(`${directory}/${name}`, relative)
    else assets[relative] = info.size
  }
}
measure('')
const versions = {}
for (const name of ['@imagemagick/magick-wasm','@ffmpeg/core','@mssio/qpdf-wasm','7z-wasm','libraw-wasm',
  '@mlightcad/libredwg-web','pdf-lib','pdfjs-dist','marked','tesseract.js','tesseract.js-core','@tesseract.js-data/ara',
  '@tesseract.js-data/eng','onnxruntime-web','@rmbg/model-u2netp','webgpu-video-upscaler','@e965/xlsx','libheif-js',
  'fonteditor-core','imagetracerjs','@lingo-reader/mobi-parser','dxf','three']) {
  try { versions[name] = JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8')).version }
  catch { /* Optional .NET engines are versioned in the desktop project. */ }
}
writeFileSync(`${root}/engine-manifest.json`, JSON.stringify({totalBytes: Object.values(assets).reduce((sum, size) => sum + size, 0), assets, versions}, null, 2))
console.log('Prepared offline conversion engines in', root)