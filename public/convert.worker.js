// A fresh worker owns each job's virtual filesystem and releases its WASM heap on exit.
const root = new URL('./engines/', import.meta.url).href
const load = (name) => import(root + name)
const progress = value => postMessage({progress: Math.round(value)})
const bytes = async blob => new Uint8Array(await blob.arrayBuffer())
let magick
async function imageEngine() {
  if (!magick) {
    magick = await load('magick.js')
    await magick.initializeImageMagick(new URL('magick.wasm', root))
  }
  return magick
}

function canvas(w, h) {
  if (!(w > 0 && h > 0) || w * h > 80000000 || Math.max(w, h) > 32767) throw Error('أبعاد الصورة كبيرة جدًا. جرّب أبعادًا أصغر.')
  return new OffscreenCanvas(w, h)
}
async function decode(file, ext, isRaw) {
  if (isRaw) {
    const {default: Raw} = await load('libraw/index.js')
    const raw = new Raw()
    try {
      await raw.open(await bytes(file), {outputBps: 8, useCameraWb: true})
      const {width, height, data, colors} = await raw.imageData()
      const out = canvas(width, height)
      const pix = new ImageData(width, height)
      for (let i = 0, j = 0; i < data.length; i += colors || 3, j += 4) {
        pix.data[j] = data[i]; pix.data[j+1] = data[i+1]; pix.data[j+2] = data[i+2]; pix.data[j+3] = 255
      }
      out.getContext('2d').putImageData(pix, 0, 0)
      return out
    } finally { raw.dispose() }
  }
  try { return await createImageBitmap(file) } catch { /* Decode non-browser formats below. */ }
  if (ext === 'heic' || ext === 'heif') {
    const heif = await (await load('heif.js')).default
    const image = new heif.HeifDecoder().decode(await bytes(file))[0]
    if (!image) throw Error('تعذّرت قراءة صورة HEIC.')
    const out = canvas(image.get_width(), image.get_height())
    const ctx = out.getContext('2d')
    const data = await new Promise(resolve => image.display(ctx.createImageData(out.width, out.height), resolve))
    ctx.putImageData(data, 0, 0)
    return out
  }
  const {ImageMagick, MagickFormat} = await imageEngine()
  const data = await bytes(file)
  const convert = im => {
    im.autoOrient()
    return im.write(MagickFormat.Png, buffer => buffer.slice())
  }
  const png = ['tga','icb','vda','vst','art','hrz'].includes(ext)
    ? ImageMagick.read(data, ext.toUpperCase(), convert) : ImageMagick.read(data, convert)
  return createImageBitmap(new Blob([png], {type: 'image/png'}))
}

// Limit background removal to pixels connected to a corner, not matching foreground details.
function cutout(ctx, w, h, tolerance) {
  const image = ctx.getImageData(0, 0, w, h)
  const pixels = image.data
  const stack = new Uint32Array(w * h)
  for (const corner of [0, w - 1, w * (h-1), w*h-1]) {
    const start = corner * 4
    if (!pixels[start + 3]) continue
    const r = pixels[start], g = pixels[start + 1], b = pixels[start + 2]
    let count = 0
    function visit(index) {
      const i = index * 4
      if (!pixels[i+3]) return
      const d = (r - pixels[i]) ** 2 + (g - pixels[i+1]) ** 2 + (b - pixels[i+2]) ** 2
      if (d > tolerance ** 2 * 3) return
      pixels[i+3] = 0
      stack[count++] = index
    }
    visit(corner)
    while (count) {
      const i = stack[--count]
      if (i % w > 0) visit(i-1)
      if ((i+1) % w > 0) visit(i+1)
      if (i >= w) visit(i-w)
      if (i < w*(h-1)) visit(i+w)
    }
  }
  ctx.putImageData(image, 0, 0)
}
async function picture({file, ext, to, opts: o, isRaw, compress}) {
  const original = await decode(file, ext, isRaw)
  progress(35)
  const r = o.region
  const x = Math.floor(original.width * o.x / 100), y = Math.floor(original.height * o.y / 100)
  const rw = Math.min(original.width - x, Math.max(1, Math.round(original.width * o.w / 100)))
  const rh = Math.min(original.height - y, Math.max(1, Math.round(original.height * o.h / 100)))
  if (r === 'pixel') {
    const mask = canvas(Math.max(1, Math.floor(rw / 16)), Math.max(1, Math.floor(rh / 16)))
    mask.getContext('2d').drawImage(original, x, y, rw, rh, 0, 0, mask.width, mask.height)
    const source = canvas(original.width, original.height)
    const ctx = source.getContext('2d')
    ctx.drawImage(original, 0, 0)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(mask, x, y, rw, rh)
    return edit(source)
  }
  return edit(original)

  async function edit(src) {
    const w0 = r === 'crop' ? rw : src.width, h0 = r === 'crop' ? rh : src.height
    const scale = o.width ? o.width/w0 : o.height ? o.height/h0 : o.percent/100
    let w = Math.max(1, Math.round(o.width || w0 * scale)), h = Math.max(1, Math.round(o.height || h0 * scale))
    if (to === 'ico' && Math.max(w, h) > 256) {
      const k = 256 / Math.max(w, h)
      w = Math.max(1, Math.round(w*k)); h = Math.max(1, Math.round(h*k))
    }
    let out = o.rotate % 180 ? canvas(h, w) : canvas(w, h)
    const ctx = out.getContext('2d', {willReadFrequently: o.removeBg || to === 'svg'})
    ctx.imageSmoothingQuality = 'high'
    ctx.translate(out.width / 2, out.height / 2)
    ctx.rotate(o.rotate * Math.PI / 180)
    ctx.scale(o.mirror ? -1 : 1, o.vertical ? -1 : 1)
    if (o.gray) ctx.filter = 'grayscale(100%)'
    ctx.drawImage(src, r === 'crop' ? x : 0, r === 'crop' ? y : 0, w0, h0, -w/2, -h/2, w, h)
    ctx.resetTransform()
    ctx.filter = 'none'
    if (o.removeBg && o.cutoutAI) await (await import('./vision.js')).isolate(out)
    else if (o.removeBg) cutout(ctx, out.width, out.height, o.tolerance)
    if (['jpg','bmp'].includes(to)) {
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, out.width, out.height)
    }
    if (o.upscale === 2 || o.upscale === 4) {
      out = await (await import('./vision.js')).restore(out,o.upscale,canvas,progress)
    } else progress(65)
    if (to === 'svg') {
      const tracer = (await load('trace.js')).default
      const pixels = ctx.getImageData(0, 0, out.width, out.height)
      return new Blob([tracer.imagedataToSVG(pixels, {numberofcolors: 16, pathomit: 8, roundcoords: 2})])
    }
    const mime = {jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp'}[to]
    const profile = !o.strip && ['jpg','png','webp'].includes(ext)
    const simple = mime && !o.dpi && !profile && !(compress && to === 'png')
    let input, source
    async function encode(quality) {
      if (simple) {
        const result = await out.convertToBlob({type:mime, quality:quality/100})
        if (result.type === mime) return result
      }
      const m = await imageEngine()
      input ??= await bytes(await out.convertToBlob())
      if (profile) source ??= await bytes(file)
      return m.ImageMagick.read(input, im => {
        if (source) m.ImageMagick.read(source, other => {
          for (const name of other.profileNames) {
            const profile = other.getProfile(name)
            if (profile) im.setProfile(profile)
          }
        })
        if (o.strip) im.strip()
        im.quality = quality
        if (o.dpi) im.density = new m.Density(o.dpi)
        if (compress && to === 'png') {
          const quant = new m.QuantizeSettings()
          quant.colors = Math.max(16, Math.round(quality * 2.56))
          im.quantize(quant)
        }
        return im.write(to.toUpperCase(), data => new Blob([data.slice()]))
      })
    }
    const budget = o.maxMB*1024**2
    if (!(budget > 0) || !['jpg','webp'].includes(to)) return encode(o.quality)
    let low = 1, high = 100, best
    while (low <= high) {
      const mid = (low+high) >> 1
      const candidate = await encode(mid)
      if (candidate.size <= budget) { best = candidate; low = mid+1 }
      else high = mid-1
    }
    if (!best) throw Error('الحجم المطلوب صغير جدًا. قلّل أبعاد الصورة أو ارفع الحجم المستهدف.')
    return best
  }
}

async function media({file, ext, to, args}) {
  const {default: create} = await load('ffmpeg/ffmpeg-core.js')
  const core = await create({mainScriptUrlOrBlob: root + 'ffmpeg/ffmpeg-core.js#' + btoa(JSON.stringify({wasmURL: root + 'ffmpeg/ffmpeg-core.wasm'}))})
  core.setProgress(({progress: p}) => { if (p >= 0 && p <= 1) progress(15 + p*80) })
  core.FS.writeFile(`input.${ext}`, await bytes(file))
  let detail = ''
  core.setLogger(({message}) => { if (message.includes('Unknown encoder')) detail = 'هذا الترميز غير متاح في المحرك المدمج.' })
  if (core.exec(...args) !== 0) throw Error(detail || 'تعذّر تحويل الوسائط. تحقّق من الترميز ووجود المسار المطلوب.')
  return new Blob([core.FS.readFile(`output.${to}`)])
}
async function archive({files, to, repack, ext}) {
  const {default: make} = await load('7zz.js')
  const seven = await make({locateFile: name => root + name, print: () => {}, printErr: () => {}})
  const fs = seven.FS
  fs.mkdir('/input'); fs.chdir('/input')
  if (repack) {
    const filename = `/source.${ext}`
    fs.writeFile(filename, await bytes(files[0]))
    if (seven.callMain(['x', '-y', '-bso0', '-bsp0', '-p', filename]) > 1) throw Error('تعذّر فتح الأرشيف، قد يكون تالفًا أو مشفرًا.')
  } else {
    for (const [i, file] of files.entries()) {
      let name = file.name.replace(/[\\/]/g, '_')
      if (['.', '..', ''].includes(name)) name = 'file'
      while (fs.analyzePath(name).exists) name = `${i+1}-${name}`
      fs.writeFile(name, await bytes(file))
      progress(10 + 35 * (i+1)/files.length)
    }
  }
  const path = `/result.${to}`
  if (seven.callMain(['a', '-t' + to, '-y', '-bso0', '-bsp0', path, '.']) > 1) throw Error('تعذّر ضغط هذه الملفات.')
  return new Blob([fs.readFile(path)])
}
async function font({file, ext, to}) {
  // fonteditor uses the provided local WASM URL only in its browser branch.
  self.window = self
  const {default: lib} = await load('fonts.js')
  if ([ext, to].includes('woff2')) await lib.woff2.init(root + 'woff2.wasm')
  const {unzlibSync, zlibSync} = await load('fflate.js')
  let sfnt = await file.arrayBuffer()
  if (ext === 'woff2') sfnt = lib.woff2.decode(sfnt).buffer
  if (ext === 'woff') sfnt = lib.woff2ttf(sfnt, {inflate: data => unzlibSync(new Uint8Array(data))})
  if (ext === 'eot' || (to === 'ttf' && new DataView(sfnt).getUint32(0) === 0x4f54544f)) {
    sfnt = lib.createFont(sfnt, {type: ext === 'eot' ? 'eot' : 'otf', hinting: true}).write({type:'ttf', hinting:true})
  }
  if (to === 'woff2') return new Blob([lib.woff2.encode(sfnt)])
  if (to === 'woff') return new Blob([lib.ttf2woff(sfnt, {deflate:data => zlibSync(new Uint8Array(data))})])
  if (to === 'eot') return new Blob([lib.ttf2eot(sfnt)])
  return new Blob([sfnt])
}
async function model3d({file, ext, to}) {
  const {convertModel3d} = await load('model3d.js')
  return convertModel3d(file,ext,to)
}
async function drawing({file, ext, to}) {
  if (ext === 'dxf' && !(await file.slice(0, 24).text()).startsWith('AutoCAD Binary DXF')) {
    const {default: dxf} = await load('dxf.js')
    const helper = new dxf.Helper(await file.text())
    if (!helper.parsed.entities.length) throw Error('الرسم لا يحتوي على عناصر صالحة.')
    return new Blob([helper.toSVG()])
  }
  const {LibreDwg, Dwg_File_Type} = await load('cad/dwg.js')
  const lib = await LibreDwg.create(root.slice(0,-1))
  const bytes = await file.arrayBuffer()
  if (to === 'dxf') {
    const output = lib.dwg_write_dxf(bytes)
    if (!output) throw Error('تعذّر تصدير الرسم إلى DXF.')
    return new Blob([output])
  }
  const ptr = lib.dwg_read_data(bytes, Dwg_File_Type[ext.toUpperCase()])
  if (!ptr) throw Error('تعذّرت قراءة الرسم الهندسي.')
  try { return new Blob([lib.dwg_to_svg(lib.convert(ptr))]) } finally { lib.dwg_free(ptr) }
}

const engines = {picture, media, archive, font, drawing, model3d}
self.onmessage = async ({data}) => {
  try {
    progress(7)
    const blob = await engines[data.engine](data)
    if (!blob?.size) throw Error('لم ينتج المحرك بيانات صالحة.')
    postMessage({blob})
  } catch (error) {
    console.error(error)
    postMessage({error: error.message || 'فشل محرك التحويل.'})
  }
}