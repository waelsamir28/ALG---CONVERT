// Runs in the conversion worker. All model and runtime bytes come from wwwroot.
import * as ort from './engines/ort.wasm.min.mjs'
const root = new URL('./engines/', import.meta.url).href
ort.env.wasm.wasmPaths = root
ort.env.wasm.numThreads = 1
ort.env.logLevel = 'error'

async function model(name) {
  return ort.InferenceSession.create(root + name + '.onnx', {executionProviders: ['wasm']})
}

// NCHW planar input, retaining the original RGBA for alpha compositing.
function tensor(pixels, w, h, normalize = false) {
  const plane = w * h
  const values = new Float32Array(3 * plane)
  const peak = 255
  for (let c = 0; c < 3; c++) {
    const mean = normalize ? [.485, .456, .406][c] : 0
    const std = normalize ? [.229, .224, .225][c] : 1
    for (let i = 0; i < plane; i++) values[c*plane+i] = (pixels[4*i+c]/peak - mean)/std
  }
  return new ort.Tensor('float32', values, [1, 3, h, w])
}

export async function isolate(source) {
  const mask = new OffscreenCanvas(320,320)
  const ctx = mask.getContext('2d', {willReadFrequently:true})
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source,0,0,320,320)
  const image = ctx.getImageData(0,0,320,320)
  const session = await model('u2netp')
  try {
    const input = tensor(image.data,320,320,true)
    const output = session.outputNames[0]
    const result = await session.run({[session.inputNames[0]]:input}, [output])
    const alpha = result[output].data
    let min = Infinity, max = -Infinity
    for (const value of alpha) { min = Math.min(min,value); max = Math.max(max,value) }
    if (!(max > min)) throw Error('تعذّر تحديد العنصر الرئيسي في الصورة.')
    for (let i = 0; i < alpha.length; i++) image.data[i*4+3] = (alpha[i]-min)*255/(max-min)
    ctx.putImageData(image,0,0)
    const dest = source.getContext('2d')
    dest.save()
    dest.globalCompositeOperation = 'destination-in'
    dest.drawImage(mask,0,0,source.width,source.height)
    dest.restore()
  } finally { await session.release() }
}

// General-x4v3 has a 4x output. Decode overlapping tiles to bound memory, crop
// the receptive-field margins, and average each 2x2 block for 2x restoration.
export async function restore(source, scale, canvas, progress) {
  const {width, height} = source
  const dest = canvas(width*scale,height*scale)
  const ctx = dest.getContext('2d')
  const src = source.getContext('2d', {willReadFrequently:true})
  const tile = 160, margin = 20, stride = 4/scale
  const total = Math.ceil(width/tile)*Math.ceil(height/tile)
  let done = 0
  const session = await model('general-x4v3.fp32')
  try {
    for (let y = 0; y < height; y += tile) for (let x = 0; x < width; x += tile) {
      const left = Math.max(0,x-margin), top = Math.max(0,y-margin)
      const w = Math.min(x+tile+margin,width)-left, h = Math.min(y+tile+margin,height)-top
      const rgba = src.getImageData(left,top,w,h).data
      const input = tensor(rgba,w,h)
      const results = await session.run({[session.inputNames[0]]:input})
      const output = results[session.outputNames[0]]
      const values = output.data, pitch = w*4, plane = pitch*h*4
      const block = new ImageData(Math.min(tile,width-x)*scale,Math.min(tile,height-y)*scale)
      for (let row = 0, k = 0; row < block.height; row++) {
        const start = ((y-top)*4+row*stride)*pitch+(x-left)*4
        for (let col = 0; col < block.width; col++, k += 4) {
          for (let c = 0; c < 3; c++) {
            const i = c*plane+start+col*stride
            block.data[k+c] = stride === 1 ? values[i]*255 : (values[i]+values[i+1]+values[i+pitch]+values[i+pitch+1])*63.75
          }
          block.data[k+3] = 255
        }
      }
      ctx.putImageData(block,x*scale,y*scale)
      input.dispose(); output.dispose()
      progress(42+48*++done/total)
    }
    ctx.globalCompositeOperation = 'destination-in'
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source,0,0,dest.width,dest.height)
    return dest
  } finally { await session.release() }
}
