import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { checkWheel } from './wheel-check.mjs'

const server = await preview({preview:{host:'127.0.0.1',port:4182}})
const origin = server.resolvedUrls.local[0]
const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
const page = await browser.newPage({viewport:{width:1350,height:820}})
const errors = []
const external = []
page.on('pageerror', e => errors.push(e.message))
const releaseApi = 'https://api.github.com/repos/waelsamir28/ALG---CONVERT/releases/latest'
page.on('request', req => {
  if (/^https?:/.test(req.url()) && !req.url().startsWith(origin) && req.url() !== releaseApi) external.push(req.url())
})
const click = name => page.getByRole('button', {name,exact:true}).last().click()
const input = page.locator('input[type="file"]').first()
const close = () => page.locator('.modal-head button').click()
const run = async () => {
  await page.locator('.modal-actions .primary').click()
  await page.getByText('اكتمل التحويل',{exact:true}).waitFor()
}
async function download(trigger) {
  const pending = page.waitForEvent('download')
  await trigger()
  const file = await pending
  return readFile(await file.path())
}
try {
  await page.goto(origin)
  await page.waitForSelector('.dropzone')
  assert.equal(await page.locator('html').getAttribute('dir'),'rtl')
  assert.equal(await page.locator('.quick-tool').count(),6)
  assert.equal(await page.locator('.history-row').count(),0)
  await click('الوضع الليلي')
  await page.reload()
  await page.waitForSelector('html[data-theme=dark]')
  await click('الوضع النهاري')
  await input.setInputFiles(['public/art/alg.png','public/samples/guide.pdf'])
  await page.locator('.queue-item select').first().selectOption('webp')
  await page.locator('.queue-item select').last().selectOption('txt')
  await run()
  const combined = unzipSync(await download(() => click('تنزيل الكل ZIP')))
  assert.equal(Buffer.from(combined['alg.webp'].slice(8,12)).toString(),'WEBP')
  assert.ok(combined['guide.txt'].length > 30)
  await close()
  await page.reload()
  await page.waitForSelector('.history-row')
  assert.equal(await page.locator('.history-row').count(),2)
  await click('سجل التحويلات')
  await page.locator('.statistics').waitFor()
  await page.locator('.history-filters select').selectOption('txt')
  assert.equal(await page.locator('.history-row').count(),1)
  await click('الرئيسية')
  await click('دمج PDF')
  await input.setInputFiles(['public/samples/guide.pdf','public/art/alg.png'])
  await run()
  const pdf = await download(() => click('تنزيل الملف'))
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-')
  await close()
  await click('جميع الأدوات')
  await click('تقسيم PDF')
  await input.setInputFiles({name:'merged.pdf', mimeType:'application/pdf',buffer:pdf})
  await run()
  const pages = unzipSync(await download(() => click('تنزيل الملف')))
  assert.equal(Object.keys(pages).length,2)
  await close()
  await click('استخراج النصوص')
  await input.setInputFiles('public/samples/guide.pdf')
  await run()
  const recognized = (await download(() => click('تنزيل الملف'))).toString()
  assert.match(recognized,/ALG/i)
  assert.match(recognized,/[\u0600-\u06ff]/)
  await close()
  const wav = Buffer.alloc(16044)
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28); wav.writeUInt16LE(2,32)
  wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(16000,40)
  await input.setInputFiles({name:'mono.wav', mimeType:'audio/wav', buffer:wav})
  await page.locator('.queue-item select').selectOption('ogg')
  await run()
  assert.equal((await download(() => click('تنزيل الملف'))).subarray(0,4).toString(), 'OggS')
  await close()
  await input.setInputFiles({name:'bounded.wav',mimeType:'audio/wav',buffer:wav})
  await page.locator('.queue-item select').selectOption('mp3')
  await page.getByRole('button',{name:'خيارات التحويل',exact:true}).click()
  await page.getByLabel('الحجم المستهدف لكل ملف (MB)').fill('0.04')
  await run()
  assert.ok((await download(() => click('تنزيل الملف'))).length <= 0.04*1024*1024)
  await close()
  // Two 17x11 GIF frames exercise the video tool and padding for odd dimensions.
  const gif = Buffer.from('R0lGODlhEQALAIEAABl3+gAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQACgAAACwAAAAAEQALAAAIGAABCBxIsKDBgwgTKlzIsKHDhxAjSoQYEAAh+QQBCgABACwAAAAAEQALAIH/8n0AAAAAAAAAAAAIGAABCBxIsKDBgwgTKlzIsKHDhxAjSoQYEAA7','base64')
  await click('تحويل الفيديو')
  await input.setInputFiles({name:'video.gif', mimeType:'image/gif', buffer:gif})
  await page.locator('.queue-item select').selectOption('mov')
  await run()
  assert.equal((await download(() => click('تنزيل الملف'))).subarray(4,8).toString(), 'ftyp')
  await close()

  const historyBeforePreview = await page.locator('.history-row').count()
  await click('تحويل الصور')
  await input.setInputFiles('public/art/alg.png')
  await page.locator('.queue-item select').selectOption('webp')
  await page.getByRole('button',{name:'مقارنة قبل وبعد'}).click()
  await page.locator('.comparison-mask img').waitFor()
  const slider = page.getByLabel('موضع المقارنة')
  await slider.evaluate(el => {el.value='35';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))})
  assert.equal(await slider.inputValue(),'35')
  await page.locator('.modal-head button').last().click()
  await close()
  assert.equal(await page.locator('.history-row').count(),historyBeforePreview)

  // Browser rename creates a new named download and never mutates the source.
  const renameSource = await readFile('public/art/alg.png')
  await click('جميع الأدوات')
  await click('إعادة تسمية الملفات')
  await input.setInputFiles({name:'original.png',mimeType:'image/png',buffer:renameSource})
  await page.getByLabel('اسم الملف الجديد').fill('renamed.png')
  await run()
  const renamed = await download(() => click('تنزيل الملف'))
  assert.deepEqual(renamed,renameSource)
  await close()

  // Hold one worker on a substantial local model so pause can be exercised while
  // three sequential jobs are queued; active work completes, the remaining jobs wait.
  await page.getByRole('button',{name:'الإعدادات',exact:true}).click()
  await page.getByLabel('التحويلات المتزامنة').selectOption('1')
  await page.getByRole('button',{name:'الرئيسية',exact:true}).click()
  await click('جميع الأدوات')
  await click('تحسين دقة الصور')
  await input.setInputFiles(Array.from({length:3},(_,i)=>({name:`pause-${i}.png`,mimeType:'image/png',buffer:renameSource})))
  await page.getByLabel('تحسين الدقة').selectOption('4')
  await page.locator('.modal-actions .primary').click()
  await page.locator('.queue-item .processing').first().waitFor()
  await page.getByRole('button',{name:'إيقاف مؤقت',exact:true}).click()
  await page.waitForTimeout(450)
  assert.ok(await page.locator('.queue-item .success').count() < 3)
  await page.getByRole('button',{name:'استئناف',exact:true}).click()
  await page.getByText('اكتمل التحويل',{exact:true}).waitFor({timeout:120000})
  await close()

  // Create a text + image + aligned table PDF. DOCX preserves editable text/table,
  // embeds raster figures, and has a separate faithful page-image mode.
  const example = await PDFDocument.create()
  const examplePage = example.addPage([600,800])
  const exampleFont = await example.embedFont(StandardFonts.Helvetica)
  examplePage.drawText('Example document, editable text, 123',{x:40,y:740,size:20,font:exampleFont,color:rgb(0,0,0)})
  examplePage.drawText('Column A          Column B',{x:50,y:660,size:13,font:exampleFont})
  examplePage.drawText('Value 1             Value 2',{x:50,y:635,size:13,font:exampleFont})
  const exampleImage = await example.embedPng(await readFile('public/art/alg.png'))
  examplePage.drawImage(exampleImage,{x:80,y:100,width:180,height:180})
  const examplePdf = Buffer.from(await example.save())
  await click('جميع الأدوات')
  await click('PDF إلى Word')
  await input.setInputFiles({name:'example.pdf',mimeType:'application/pdf',buffer:examplePdf})
  await run()
  const editableWord = unzipSync(await download(() => click('تنزيل الملف')))
  const editableXml = new TextDecoder().decode(editableWord['word/document.xml'])
  assert.match(editableXml,/Example document/)
  assert.match(editableXml,/<w:tbl>/)
  assert.ok(Object.keys(editableWord).some(name => name.startsWith('word/media/')))
  assert.match(editableXml,/r:embed="rId1"/)
  await close()
  await click('جميع الأدوات')
  await click('PDF إلى Word')
  await input.setInputFiles({name:'visual.pdf',mimeType:'application/pdf',buffer:examplePdf})
  await page.getByLabel('تخطيط Word').selectOption('visual')
  await run()
  const visualWord = unzipSync(await download(() => click('تنزيل الملف')))
  assert.ok(visualWord['word/media/image1.png'].length > 1000)
  assert.doesNotMatch(new TextDecoder().decode(visualWord['word/document.xml']),/Example document/)
  await close()

  // Real local ONNX models: U²-Netp, 2x/4x Real-ESRGAN, and target-size JPEG search.
  const vision = await page.evaluate(async () => {
    const original = await createImageBitmap(await (await fetch('./art/alg.png')).blob())
    const tiny = new OffscreenCanvas(48,48)
    tiny.getContext('2d').drawImage(original,0,0,48,48)
    original.close()
    const image = await tiny.convertToBlob()
    const run = (opts,to='png') => new Promise((resolve,reject) => {
      const worker = new Worker('./convert.worker.js',{type:'module'})
      worker.onerror = () => {worker.terminate();reject(Error('worker failed'))}
      worker.onmessage = async ({data}) => {
        if (data.error) {worker.terminate();reject(Error(data.error));return}
        if (!data.blob) return
        const bitmap = await createImageBitmap(data.blob)
        let transparent=0
        if(opts.removeBg) {
          const canvas = new OffscreenCanvas(bitmap.width,bitmap.height)
          const context = canvas.getContext('2d')
          context.drawImage(bitmap,0,0)
          const pixels=context.getImageData(0,0,canvas.width,canvas.height).data
          for(let i=3;i<pixels.length;i+=4)if(pixels[i]<255)transparent++
        }
        resolve({width:bitmap.width,height:bitmap.height,size:data.blob.size,transparent});bitmap.close();worker.terminate()
      }
      worker.postMessage({engine:'picture',file:image,ext:'png',to,opts:{quality:90,width:0,height:0,percent:100,dpi:0,strip:true,rotate:0,mirror:false,vertical:false,gray:false,removeBg:false,cutoutAI:false,tolerance:38,region:'none',x:0,y:0,w:100,h:100,maxMB:0,upscale:1,...opts}})
    })
    return {cutout:await run({removeBg:true,cutoutAI:true}),twice:await run({upscale:2}),four:await run({upscale:4}),bounded:await run({maxMB:.03},'jpg')}
  })
  assert.deepEqual([vision.twice.width,vision.twice.height],[96,96])
  assert.deepEqual([vision.four.width,vision.four.height],[192,192])
  assert.ok(vision.cutout.size > 0 && vision.cutout.transparent > 0 && vision.bounded.size <= .03*1024*1024)

  await checkWheel(page)
  await page.getByTitle('تجربة القائمة الدائرية').click()
  await page.keyboard.press('Tab')
  await page.getByText('تدوير', {exact:true}).waitFor()
  await page.keyboard.press('Escape')
  const dataTransfer = await page.evaluateHandle(async () => {
    const dt = new DataTransfer()
    dt.items.add(new File([await (await fetch('./art/alg.png')).blob()], 'drag.png', {type:'image/png'}))
    return dt
  })
  // Hold the worker request briefly so a fast conversion's live meter is observable.
  await page.route('**/convert.worker.js', async route => {
    await new Promise(resolve => setTimeout(resolve,450))
    await route.continue()
  }, {times:1})
  await page.dispatchEvent('.dropzone','dragover',{ctrlKey:true,dataTransfer,clientX:456,clientY:320})
  const jpg = await download(async () => {
    await page.dispatchEvent('.sector[aria-label="JPG"] .sector-target','drop',{dataTransfer,ctrlKey:true})
    const meter = page.locator('.wheel-status .wheel-face')
    assert.equal(await meter.getAttribute('data-theme-name'),'aurora')
    assert.equal(await meter.getAttribute('data-work'),'wave')
  })
  assert.equal(jpg.readUInt16BE(0),0xffd8)
  await page.locator('.wheel-status').waitFor({state:'detached'})
  await input.setInputFiles([
    {name:'broken.png',mimeType:'image/png',buffer:Buffer.from('invalid')},
    {name:'good.png',mimeType:'image/png',buffer:await readFile('public/art/alg.png')},
  ])
  await page.locator('.modal-actions .primary').click()
  await page.locator('.queue-item .job-error').waitFor()
  await page.locator('.queue-item .success').waitFor()
  await close()
  await page.setViewportSize({width:390,height:844})
  assert.equal(await page.evaluate(() => document.body.scrollWidth),390)
  await page.setViewportSize({width:1350,height:820})
  await input.setInputFiles({name:'recover-me.png',mimeType:'image/png',buffer:await readFile('public/art/alg.png')})
  await page.waitForTimeout(550)
  await page.reload()
  await page.locator('.queue-item').waitFor({timeout:10000})
  assert.ok((await page.locator('.queue-item .filename').first().textContent()).includes('recover-me.png'))
  await close()
  await page.route(releaseApi,route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({tag_name:'v2.1.0'})}))
  await page.getByRole('button',{name:'الإعدادات',exact:true}).click()
  await page.getByRole('button',{name:'تحقق الآن',exact:true}).click()
  await page.getByText('يتوفر الإصدار v2.1.0. تنزيله يدويًا من صفحة الإصدارات.',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  assert.deepEqual(external,[])
  console.log('Passed: dashboard, history/statistics, theme, resumable queue, comparison controls, PDF/OCR/DOCX modes, local AI/2x/4x, image size limit, media, ZIP, radial actions, failures, mobile and offline requests.')
} finally {
  await browser.close()
  await server.close()
}