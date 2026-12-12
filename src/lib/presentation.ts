import { strToU8, zipSync } from 'fflate'
import type { Options } from './model'
import { canvasBlob } from './processing'
import { openPDF, pages, rasterPage } from './pdf'
import type { Progress } from './processing'

const NS='http://schemas.openxmlformats.org/presentationml/2006/main'
const A='http://schemas.openxmlformats.org/drawingml/2006/main'
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PKG='http://schemas.openxmlformats.org/package/2006/relationships'
const rel=(id:string,type:string,target:string)=>`<Relationship Id="${id}" Type="${type}" Target="${target}"/>`
const groupTree='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
const masterXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:a="${A}" xmlns:r="${R}" xmlns:p="${NS}"><p:cSld><p:spTree>${groupTree}</p:spTree></p:cSld><p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" tx1="dk1" tx2="dk2" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="1" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`
const layoutXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:a="${A}" xmlns:r="${R}" xmlns:p="${NS}" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${groupTree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`
const themeXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="${A}" name="ALG-CONVERT"><a:themeElements><a:clrScheme name="ALG-CONVERT"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F2937"/></a:dk2><a:lt2><a:srgbClr val="F3F4F6"/></a:lt2><a:accent1><a:srgbClr val="367AF1"/></a:accent1><a:accent2><a:srgbClr val="02AE80"/></a:accent2><a:accent3><a:srgbClr val="EF363E"/></a:accent3><a:accent4><a:srgbClr val="7740F5"/></a:accent4><a:accent5><a:srgbClr val="FF7527"/></a:accent5><a:accent6><a:srgbClr val="42D4F1"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Arial"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/></a:minorFont></a:fontScheme><a:fmtScheme name="Simple"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`

export async function pdfSlides(file:File,opts:Options,progress:Progress,signal?:AbortSignal):Promise<Blob>{
  const pdf=await openPDF(file),members:Record<string,Uint8Array>={}
  let bytes=0
  try{
    const indexes=pages(opts.pages,pdf.numPages)
    if(!indexes.length)throw new Error('لا توجد صفحات للتصدير.')
    const first=(await pdf.getPage(indexes[0])).getViewport({scale:1})
    const ratio=first.width/first.height
    const maxEmu=12_700_000
    const cx=Math.round(Math.min(maxEmu,maxEmu*ratio)),cy=Math.round(Math.min(maxEmu,maxEmu/ratio))
    const slideIds=indexes.map((_,i)=>`<p:sldId id="${256+i}" r:id="rId${i+2}"/>`).join('')
    members['[Content_Types].xml']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${indexes.map((_,i)=>`<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`)
    members['_rels/.rels']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${PKG}">${rel('rId1','http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument','ppt/presentation.xml')}</Relationships>`)
    members['ppt/presentation.xml']=strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="${A}" xmlns:r="${R}" xmlns:p="${NS}"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slideIds}</p:sldIdLst><p:sldSz cx="${cx}" cy="${cy}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle/></p:presentation>`)
    members['ppt/_rels/presentation.xml.rels']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${PKG}">${rel('rId1',`${R}/slideMaster`,'slideMasters/slideMaster1.xml')}${indexes.map((_,i)=>rel(`rId${i+2}`,`${R}/slide`,`slides/slide${i+1}.xml`)).join('')}</Relationships>`)
    members['ppt/slideMasters/slideMaster1.xml']=strToU8(masterXml)
    members['ppt/slideMasters/_rels/slideMaster1.xml.rels']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${PKG}">${rel('rId1',`${R}/slideLayout`,'../slideLayouts/slideLayout1.xml')}${rel('rId2',`${R}/theme`,'../theme/theme1.xml')}</Relationships>`)
    members['ppt/slideLayouts/slideLayout1.xml']=strToU8(layoutXml)
    members['ppt/slideLayouts/_rels/slideLayout1.xml.rels']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${PKG}">${rel('rId1',`${R}/slideMaster`,'../slideMasters/slideMaster1.xml')}</Relationships>`)
    members['ppt/theme/theme1.xml']=strToU8(themeXml)
    for(const [i,index] of indexes.entries()){
      signal?.throwIfAborted()
      const page=await pdf.getPage(index),view=page.getViewport({scale:1}),scale=Math.min(2.4,2400/Math.max(view.width,view.height))
      const canvas=await rasterPage(pdf,index,scale),png=await canvasBlob(canvas)
      bytes+=png.size
      if(bytes>192*1024**2)throw new Error('حجم العرض الناتج كبير جدًا. حدد نطاق صفحات أصغر.')
      const imagePath=`ppt/media/page${i+1}.png`
      members[imagePath]=new Uint8Array(await png.arrayBuffer())
      const imageCx=Math.min(cx,Math.round(cy*canvas.width/canvas.height)),imageCy=Math.min(cy,Math.round(cx*canvas.height/canvas.width))
      const x=Math.round((cx-imageCx)/2),y=Math.round((cy-imageCy)/2)
      members[`ppt/slides/slide${i+1}.xml`]=strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="${A}" xmlns:r="${R}" xmlns:p="${NS}"><p:cSld><p:spTree>${groupTree}<p:pic><p:nvPicPr><p:cNvPr id="2" name="Page ${i+1}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${imageCx}" cy="${imageCy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`)
      members[`ppt/slides/_rels/slide${i+1}.xml.rels`]=strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${PKG}">${rel('rId1',`${R}/slideLayout`,'../slideLayouts/slideLayout1.xml')}${rel('rId2',`${R}/image`,`../media/page${i+1}.png`)}</Relationships>`)
      canvas.width=0
      page.cleanup()
      progress(10+80*(i+1)/indexes.length)
    }
    return new Blob([zipSync(members,{level:1})],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'})
  }finally{await pdf.destroy()}
}
