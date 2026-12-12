import { read as readShapefile } from 'shapefile'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { gpx, kml } from '@tmcw/togeojson'
import { toKML } from '@placemarkio/tokml'
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson'
import { xml } from './documents'
import { parseDelimited, stringifyDelimited, structuredFile } from './structured'

type MapCollection=FeatureCollection
const WGS84=/WGS[_ ]?1984|WGS\s*84|CRS[: ]?84|EPSG.{0,16}4326|AUTHORITY\s*\[\s*"EPSG"\s*,\s*"4326"/i
const projection='GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433],AUTHORITY["EPSG","4326"]]'
const asFeatureCollection=(input:unknown):MapCollection=>{
  if(input&&typeof input==='object'&&(input as {type?:string}).type==='FeatureCollection'){
    const collection=input as MapCollection
    if(!Array.isArray(collection.features))throw new Error('قائمة المعالم في GeoJSON غير صالحة.')
    return collection
  }
  if(input&&typeof input==='object'&&(input as {type?:string}).type==='Feature')return {type:'FeatureCollection',features:[input as Feature]}
  if(input&&typeof input==='object'&&'type' in input)return {type:'FeatureCollection',features:[{type:'Feature',geometry:input as Geometry,properties:{}}]}
  throw new Error('ملف GeoJSON لا يحتوي على هندسة صالحة.')
}
function positionsFrom(value:unknown):Position[]{
  if(!Array.isArray(value))return []
  if(value.length>=2&&typeof value[0]==='number'&&typeof value[1]==='number')return [value as Position]
  return value.flatMap(positionsFrom)
}
type SimpleGeometry=Exclude<Geometry,{type:'GeometryCollection'}>
function flattenGeometry(geometry:Geometry):SimpleGeometry[]{
  return geometry.type==='GeometryCollection'?geometry.geometries.flatMap(flattenGeometry):[geometry]
}
function coordinates(geometry:Geometry):Position[]{
  return flattenGeometry(geometry).flatMap(item=>positionsFrom(item.coordinates))
}
function validateWgs84(data:MapCollection):MapCollection{
  for(const feature of data.features){
    if(!feature||feature.type!=='Feature')throw new Error('يحتوي ملف الخريطة على معلم غير صالح.')
    if(!feature.geometry)continue
    const positions=coordinates(feature.geometry)
    if(!positions.length)throw new Error('تحتوي الخريطة على هندسة فارغة أو غير صالحة.')
    if(positions.some(([lon,lat])=>!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lon)>180||Math.abs(lat)>90))
      throw new Error('الإحداثيات ليست ضمن نطاق WGS 84 (خط الطول ±180 وخط العرض ±90).')
  }
  return data
}
function csvCollection(source:string):MapCollection{
  const rows=parseDelimited(source,',')
  if(!rows.length)throw new Error('ملف CSV فارغ.')
  const features=rows.map((row,index)=>{
    const lower=Object.fromEntries(Object.entries(row).map(([key,value])=>[key.trim().toLowerCase(),value]))
    let geometry:Geometry|null=null
    const raw=lower.geometry||lower.geom
    if(raw){try{const value=JSON.parse(raw) as {type?:string;coordinates?:Position|Position[]};geometry=(value.type==='Feature'?(value as unknown as Feature).geometry:value as Geometry)}catch{throw new Error(`عمود geometry في الصف ${index+2} ليس GeoJSON صالحًا.`)}}
    else{
      const lon=Number(lower.longitude??lower.lon??lower.lng??lower.x),lat=Number(lower.latitude??lower.lat??lower.y)
      if(!Number.isFinite(lon)||!Number.isFinite(lat))throw new Error('يتطلب CSV عمودي longitude وlatitude (أو lon وlat) بإحداثيات WGS 84.')
      if(Math.abs(lon)>180||Math.abs(lat)>90)throw new Error('الإحداثيات خارج نطاق WGS 84. أعد إسقاطها إلى EPSG:4326 أولًا.')
      geometry={type:'Point',coordinates:[lon,lat]}
    }
    const properties={...row};delete properties.geometry;delete properties.geom
    return {type:'Feature' as const,geometry,properties}
  })
  return {type:'FeatureCollection',features}
}
async function readZipMap(file:File):Promise<MapCollection>{
  let total=0
  const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter(entry){
    total+=entry.originalSize
    if(total>256*1024**2)throw new Error('ملف الخرائط المضغوط يتجاوز حد 256 ميغابايت بعد فك الضغط.')
    return /\.(shp|dbf|prj)$/i.test(entry.name)
  }})
  const shpName=Object.keys(entries).find(name=>name.toLowerCase().endsWith('.shp'))
  if(!shpName)throw new Error('لم يُعثر على Shapefile داخل ZIP.')
  const base=shpName.slice(0,-4),name=(ext:string)=>Object.keys(entries).find(path=>path.toLowerCase()===`${base}.${ext}`.toLowerCase())
  const prj=name('prj')
  if(prj&&!WGS84.test(new TextDecoder().decode(entries[prj])))throw new Error('الإسقاط ليس WGS 84. لا يُعاد إسقاط الإحداثيات تلقائيًا.')
  if(!prj)throw new Error('ملف .prj مفقود؛ لا يمكن التحقق من أن الإحداثيات WGS 84.')
  const data=await readShapefile(entries[shpName],name('dbf')?entries[name('dbf')!]:undefined,{encoding:'utf-8'}) as MapCollection
  return validateWgs84(data)
}
async function loadMap(file:File,ext:string):Promise<MapCollection>{
  if(ext==='json'||ext==='geojson')return asFeatureCollection(JSON.parse(await file.text()))
  if(ext==='csv')return csvCollection(await file.text())
  if(ext==='zip')return readZipMap(file)
  if(ext==='shp')throw new Error('ملف SHP منفرد لا يتضمن تعريف نظام الإحداثيات. أرسل ملف ZIP يحوي SHP وPRJ بإسقاط WGS 84.')
  let source:string
  if(ext==='kmz'){
    const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter(entry){return entry.name.toLowerCase().endsWith('.kml')&&entry.originalSize<=64*1024**2}})
    const kmlName=Object.keys(entries).find(name=>name.toLowerCase().endsWith('.kml'))
    if(!kmlName)throw new Error('لم يُعثر على doc.kml صالح داخل KMZ.')
    source=new TextDecoder().decode(entries[kmlName])
  }else source=await file.text()
  const doc=new DOMParser().parseFromString(source,'application/xml')
  if(doc.getElementsByTagName('parsererror').length)throw new Error('ملف الخريطة غير صالح.')
  const data=ext==='gpx'?gpx(doc):kml(doc) as MapCollection
  if(!data.features.length)throw new Error('لا توجد بيانات جغرافية.')
  return data
}
function mapRows(data:MapCollection){
  return data.features.map(({geometry,properties})=>({...(properties||{}),geometry:geometry?JSON.stringify(geometry):''}))
}
function csvBlob(data:MapCollection){
  const rows=mapRows(data)
  return new Blob(['\uFEFF',stringifyDelimited(rows)],{type:'text/csv;charset=utf-8'})
}
function bboxOf(points:Position[]):[number,number,number,number]{
  if(!points.length)throw new Error('لا توجد إحداثيات لتصديرها.')
  const coords=points.map(([x,y])=>[Number(x),Number(y)] as const)
  return [Math.min(...coords.map(c=>c[0])),Math.min(...coords.map(c=>c[1])),Math.max(...coords.map(c=>c[0])),Math.max(...coords.map(c=>c[1]))]
}
function ringArea(ring:Position[]){
  let area=0
  for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];area+=Number(a[0])*Number(b[1])-Number(b[0])*Number(a[1])}
  return area/2
}
const littleInt=(view:DataView,offset:number,value:number)=>view.setInt32(offset,value,true)
const littleDouble=(view:DataView,offset:number,value:number)=>view.setFloat64(offset,value,true)
function shpHeader(shapeType:number,bbox:[number,number,number,number],fileWords:number){
  const header=new Uint8Array(100),view=new DataView(header.buffer)
  view.setInt32(0,9994,false);view.setInt32(24,fileWords,false);littleInt(view,28,1000);littleInt(view,32,shapeType)
  littleDouble(view,36,bbox[0]);littleDouble(view,44,bbox[1]);littleDouble(view,52,bbox[2]);littleDouble(view,60,bbox[3])
  return header
}
function writeDbf(rows:Record<string,unknown>[]){
  const names=[...new Set(rows.flatMap(row=>Object.keys(row)))].slice(0,255)
  const fields=names.map((name,index)=>{
    const values=rows.map(row=>row[name]).filter(value=>value!=null)
    const numeric=values.length>0&&values.every(value=>typeof value==='number'&&Number.isFinite(value))
    const logical=values.length>0&&values.every(value=>typeof value==='boolean')
    const ascii=name.normalize('NFKD').replace(/[^A-Za-z0-9_]/g,'_').slice(0,10)||`FIELD${index+1}`
    return {name:ascii,type:numeric?'N':logical?'L':'C',length:numeric?24:logical?1:254,decimals:numeric?6:0,key:name}
  })
  const headerLength=32+fields.length*32+1,recordLength=1+fields.reduce((sum,field)=>sum+field.length,0)
  if(recordLength>65535)throw new Error('عدد حقول Shapefile أكبر من الحد الآمن.')
  const output=new Uint8Array(headerLength+recordLength*rows.length+1),view=new DataView(output.buffer),now=new Date()
  output[0]=3;output[1]=now.getFullYear()-1900;output[2]=now.getMonth()+1;output[3]=now.getDate();view.setUint32(4,rows.length,true);view.setUint16(8,headerLength,true);view.setUint16(10,recordLength,true);output[29]=0xc8
  let offset=32
  for(const field of fields){
    const key=new TextEncoder().encode(field.name);output.set(key.subarray(0,10),offset);output[offset+11]=field.type.charCodeAt(0);output[offset+16]=field.length;output[offset+17]=field.decimals;offset+=32
  }
  output[headerLength-1]=0x0d
  const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true})
  for(let rowIndex=0;rowIndex<rows.length;rowIndex++){
    let cursor=headerLength+rowIndex*recordLength;output[cursor++]=0x20
    for(const field of fields){
      const value=rows[rowIndex][field.key]
      let text=''
      if(value!=null){
        if(field.type==='L')text=value?'T':'F'
        else if(field.type==='N')text=Number(value).toFixed(field.decimals).replace(/\.?0+$/,'')
        else text=typeof value==='object'?JSON.stringify(value):String(value)
      }
      if(field.type==='C'){
        let bytes=encoder.encode(text)
        while(bytes.length>field.length){bytes=bytes.slice(0,-1);try{decoder.decode(bytes)}catch{continue}break}
        output.fill(0x20,cursor,cursor+field.length);output.set(bytes,cursor)
      }else{
        const bytes=encoder.encode(text.slice(0,field.length));output.fill(0x20,cursor,cursor+field.length);output.set(bytes.subarray(0,field.length),cursor+Math.max(0,field.length-bytes.length))
      }
      cursor+=field.length
    }
  }
  output[output.length-1]=0x1a
  return output
}
type ShapeRecord={type:number;points:Position[];parts:number[];properties:Record<string,unknown>}
function encodeShapefile(data:MapCollection){
  const features=data.features.filter(f=>f.geometry&&coordinates(f.geometry).length)
  if(!features.length)throw new Error('لا توجد أشكال لتصديرها إلى Shapefile.')
  const family=(g:Geometry)=>g.type==='Point'||g.type==='MultiPoint'?'point':g.type.includes('Line')?'line':g.type.includes('Polygon')?'polygon':'unsupported'
  const kind=family(features[0].geometry!)
  if(kind==='unsupported'||features.some(f=>family(f.geometry!)!==kind))throw new Error('Shapefile واحد لا يجمع أنواع هندسة مختلفة. افصل النقاط والخطوط والمضلعات.')
  const shapeType=kind==='point'? (features.every(f=>f.geometry!.type==='Point')?1:8) : kind==='line'?3:5
  const records:ShapeRecord[]=features.map(feature=>{
    const geometry=feature.geometry!,type=shapeType,parts:number[]=[],points:Position[]=[]
    if(geometry.type==='Point')points.push(geometry.coordinates)
    else if(geometry.type==='MultiPoint')points.push(...geometry.coordinates)
    else if(geometry.type==='Polygon'||geometry.type==='MultiPolygon'){
      const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates
      for(const polygon of polygons)for(const [ringIndex,original] of polygon.entries()){
        let ring=[...original]
        const shouldBePositive=ringIndex>0
        if(ring.length>2&&((ringArea(ring)>0)!==shouldBePositive))ring.reverse()
        const first=ring[0],last=ring.at(-1)
        if(first&&last&&(first[0]!==last[0]||first[1]!==last[1]))ring=[...ring,first]
        if(ring.length){parts.push(points.length);points.push(...ring)}
      }
    }else if(geometry.type==='GeometryCollection')throw new Error('قسّم GeometryCollection إلى أشكال منفصلة قبل إنشاء Shapefile.')
    else{
      const lines=geometry.type==='LineString'?[geometry.coordinates]:geometry.coordinates
      for(const line of lines){parts.push(points.length);points.push(...line)}
    }
    return {type,points,parts,properties:(feature.properties||{}) as Record<string,unknown>}
  })
  const all=records.flatMap(record=>record.points)
  if(all.some(([x,y])=>!Number.isFinite(Number(x))||!Number.isFinite(Number(y))||Math.abs(Number(x))>180||Math.abs(Number(y))>90))throw new Error('تصدير Shapefile يقبل إحداثيات WGS 84 فقط.')
  const bbox=bboxOf(all)
  const content=records.map(record=>{
    const points=record.points,parts=record.parts
    const size=record.type===1?20:record.type===8?40+points.length*16:44+parts.length*4+points.length*16
    const bytes=new Uint8Array(size),view=new DataView(bytes.buffer);littleInt(view,0,record.type)
    if(record.type===1){littleDouble(view,4,Number(points[0][0]));littleDouble(view,12,Number(points[0][1]))}
    else{
      const box=bboxOf(points);littleDouble(view,4,box[0]);littleDouble(view,12,box[1]);littleDouble(view,20,box[2]);littleDouble(view,28,box[3])
      if(record.type===8){littleInt(view,36,points.length);let offset=40;for(const point of points){littleDouble(view,offset,Number(point[0]));littleDouble(view,offset+8,Number(point[1]));offset+=16}}
      else{
        littleInt(view,36,parts.length);littleInt(view,40,points.length);let offset=44
        for(const part of parts){littleInt(view,offset,part);offset+=4}
        for(const point of points){littleDouble(view,offset,Number(point[0]));littleDouble(view,offset+8,Number(point[1]));offset+=16}
      }
    }
    return bytes
  })
  const shpLength=100+records.reduce((sum,_,i)=>sum+8+content[i].length,0),shp=new Uint8Array(shpLength),shpView=new DataView(shp.buffer)
  shp.set(shpHeader(shapeType,bbox,shpLength/2))
  let offset=100,wordOffset=50
  for(const [i,bytes] of content.entries()){
    shpView.setInt32(offset,i+1,false);shpView.setInt32(offset+4,bytes.length/2,false);shp.set(bytes,offset+8);offset+=8+bytes.length;wordOffset+=4+bytes.length/2
  }
  const shxLength=100+records.length*8,shx=new Uint8Array(shxLength),shxView=new DataView(shx.buffer)
  shx.set(shpHeader(shapeType,bbox,shxLength/2));offset=100;wordOffset=50
  for(const bytes of content){shxView.setInt32(offset,wordOffset,false);shxView.setInt32(offset+4,bytes.length/2,false);offset+=8;wordOffset+=4+bytes.length/2}
  const dbf=writeDbf(records.map(record=>record.properties))
  return zipSync({'map.shp':shp,'map.shx':shx,'map.dbf':dbf,'map.prj':strToU8(projection),'map.cpg':strToU8('UTF-8')},{level:1})
}

export async function mapFile(file:File,ext:string,to:string){
  const data=validateWgs84(await loadMap(file,ext))
  if(!data.features.length)throw new Error('لا توجد بيانات جغرافية.')
  if(to==='geojson'||to==='json')return new Blob([JSON.stringify(data,null,2)],{type:'application/geo+json;charset=utf-8'})
  if(to==='csv')return csvBlob(data)
  if(to==='xlsx')return structuredFile(new File([JSON.stringify(mapRows(data))],'features.json',{type:'application/json'}),'json','xlsx')
  if(to==='zip')return new Blob([encodeShapefile(data)],{type:'application/zip'})
  if(to==='kmz')return new Blob([zipSync({'doc.kml':strToU8(toKML(data))},{level:6})],{type:'application/vnd.google-earth.kmz'})
  if(to==='kml')return new Blob([toKML(data)],{type:'application/vnd.google-earth.kml+xml'})
  if(to==='gpx'){
    const xmlFeatures:string[]=[]
    for(const {geometry,properties} of data.features){
      if(!geometry)continue
      const name=properties?.name?`<name>${xml(String(properties.name))}</name>`:''
      const point=(coords:Position,tag:string,extra='')=>`<${tag} lat="${Number(coords[1])}" lon="${Number(coords[0])}">${coords[2]==null?'':`<ele>${Number(coords[2])}</ele>`}${extra}</${tag}>`
      for(const geo of flattenGeometry(geometry)){
        if(geo.type==='Point')xmlFeatures.push(point(geo.coordinates,'wpt',name))
        if(geo.type==='MultiPoint')xmlFeatures.push(...geo.coordinates.map(p=>point(p,'wpt',name)))
        const lines=geo.type==='LineString'?[geo.coordinates]:geo.type==='MultiLineString'||geo.type==='Polygon'?geo.coordinates:geo.type==='MultiPolygon'?geo.coordinates.flat():[]
        for(const line of lines)xmlFeatures.push(`<trk>${name}<trkseg>${line.map(p=>point(p,'trkpt')).join('')}</trkseg></trk>`)
      }
    }
    if(!xmlFeatures.length)throw new Error('لم يتم العثور على مسارات أو نقاط.')
    return new Blob([`<?xml version="1.0" encoding="UTF-8"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="ALG-CONVERT">${xmlFeatures.join('')}</gpx>`],{type:'application/gpx+xml;charset=utf-8'})
  }
  throw new Error('صيغة الخرائط المطلوبة غير مدعومة.')
}
