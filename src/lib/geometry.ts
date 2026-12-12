import { gpx, kml } from '@tmcw/togeojson'
import { toKML } from '@placemarkio/tokml'
import type { FeatureCollection, Position } from 'geojson'
import { xml } from './documents'

export async function mapFile(file: File, ext: string, to: string) {
  const source = await file.text()
  let data: FeatureCollection
  if (ext === 'geojson') {
    const parsed = JSON.parse(source)
    data = parsed.type === 'FeatureCollection' ? parsed : {type: 'FeatureCollection', features: [parsed.type === 'Feature' ? parsed : {type: 'Feature', geometry: parsed, properties: {}}]}
  } else {
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    data = ext === 'gpx' ? gpx(doc) : kml(doc) as FeatureCollection
  }
  if (!data.features.length) throw new Error('لا توجد بيانات جغرافية.')
  if (to === 'geojson') return new Blob([JSON.stringify(data, null, 2)])
  if (to === 'kml') return new Blob([toKML(data)])
  function point(coords: Position, tag: string, name = '') {
    return `<${tag} lat="${Number(coords[1])}" lon="${Number(coords[0])}">${coords[2] == null ? '' : `<ele>${Number(coords[2])}</ele>`}${name}</${tag}>`
  }
  const xmlFeatures: string[] = []
  for (const {geometry: geo, properties} of data.features) {
    if (!geo) continue
    const name = properties?.name ? `<name>${xml(String(properties.name))}</name>` : ''
    if (geo.type === 'Point') xmlFeatures.push(point(geo.coordinates, 'wpt', name))
    if (geo.type === 'MultiPoint') xmlFeatures.push(...geo.coordinates.map(p => point(p,'wpt',name)))
    const lines = geo.type === 'LineString' ? [geo.coordinates] : geo.type === 'MultiLineString' || geo.type === 'Polygon' ? geo.coordinates : geo.type === 'MultiPolygon' ? geo.coordinates.flat() : []
    for (const line of lines) xmlFeatures.push(`<trk>${name}<trkseg>${line.map(p => point(p,'trkpt')).join('')}</trkseg></trk>`)
  }
  if (!xmlFeatures.length) throw new Error('لم يتم العثور على مسارات أو نقاط.')
  return new Blob([`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="ALG-CONVERT">${xmlFeatures.join('')}</gpx>`])
}

export async function modelFile(file: File, to: string) {
  const data = await file.arrayBuffer()
  const view = new DataView(data)
  const vectors: number[][] = []
  let result = ''
  if (to === 'obj') {
    if (data.byteLength >= 84 && view.getUint32(80, true)*50 + 84 === data.byteLength) {
      for (let i = 84; i < data.byteLength; i += 50) {
        for (let j = 12; j <= 36; j += 12) vectors.push([0,4,8].map(k => view.getFloat32(i+j+k, true)))
      }
    } else {
      for (const line of new TextDecoder().decode(data).split('\n')) {
        if (/^\s*vertex\s/.test(line)) vectors.push(line.trim().split(/\s+/).slice(1,4).map(Number))
      }
    }
    vectors.forEach((v,i) => {
      result += `v ${v.join(' ')}\n`
      if (i % 3 === 2) result += `f ${i-1} ${i} ${i+1}\n`
    })
  } else {
    for (const line of new TextDecoder().decode(data).split('\n')) {
      const [type,...values] = line.split('#')[0].trim().split(/\s+/)
      if (type === 'v') vectors.push(values.slice(0,3).map(Number))
      if (type !== 'f') continue
      const ids = values.map(val => parseInt(val,10)).map(n => vectors[n < 0 ? vectors.length + n : n-1])
      for (let i = 2; i < ids.length; i++) result += `facet normal 0 0 0\nouter loop\n${[ids[0], ids[i-1], ids[i]].map(v => 'vertex ' + v.join(' ')).join('\n')}\nendloop\nendfacet\n`
    }
    if (result) result = `solid ALG\n${result}endsolid ALG\n`
  }
  if (!result || vectors.some(v => v.length !== 3 || !v.every(Number.isFinite))) throw new Error('لا يحتوي النموذج على أسطح صالحة.')
  return new Blob([result])
}