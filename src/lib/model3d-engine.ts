import { Color, Group, LoadingManager, Matrix4, Mesh, Scene, Vector3, type BufferGeometry, type Material } from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'
import { PLYExporter } from 'three/addons/exporters/PLYExporter.js'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { strToU8, zipSync } from 'fflate'
import { DOMParser as XmlDOMParser } from '@xmldom/xmldom'

type SelectorElement={localName?:string;tagName?:string;nodeName?:string;getElementsByTagName:(name:string)=>ArrayLike<SelectorElement>}
type SelectorRoot=SelectorElement & {documentElement?:SelectorElement|null}
function installXmlSelectors(document:SelectorRoot){
  const querySelectorAll=function(this:SelectorRoot,selector:string){
    let roots:SelectorRoot[]=[this],matches:SelectorElement[]=[]
    for(const name of selector.trim().split(/\s+/)){
      matches=roots.flatMap(root=>Array.from(root.getElementsByTagName('*')).filter(node=>(node.localName||node.tagName||node.nodeName||'').toLowerCase()===name.toLowerCase()))
      roots=matches
    }
    return matches
  }
  for(const node of [document,document.documentElement].filter(Boolean) as SelectorRoot[]){
    const prototype=Object.getPrototypeOf(node)
    if(!prototype.querySelectorAll)Object.defineProperty(prototype,'querySelectorAll',{value:querySelectorAll})
    if(!prototype.querySelector)Object.defineProperty(prototype,'querySelector',{value:function(this:SelectorRoot,selector:string){return querySelectorAll.call(this,selector)[0]||null}})
  }
}
class OfflineDOMParser{
  parseFromString(source:string,mimeType:string){
    const document=new XmlDOMParser().parseFromString(source,mimeType)
    installXmlSelectors(document as unknown as SelectorRoot)
    return document
  }
}
if(typeof globalThis.DOMParser==='undefined')Object.defineProperty(globalThis,'DOMParser',{value:OfflineDOMParser,configurable:true})

const colorHex=(color:Color)=>`#${color.getHexString().toUpperCase()}`
const materialColor=(material:Material|undefined)=>material&&'color' in material&&material.color instanceof Color?material.color.clone():new Color(0xcccccc)
function localAssetsOnly(){
  const manager=new LoadingManager()
  manager.setURLModifier(url=>{
    if(/^(?:data|blob):/i.test(url))return url
    throw new Error('النموذج يشير إلى مورد خارجي. أدرج مواده داخل الملف لتبقى المعالجة دون إنترنت.')
  })
  return manager
}
async function sceneFrom(file:File,ext:string):Promise<Scene>{
  const data=await file.arrayBuffer(),scene=new Scene(),manager=localAssetsOnly()
  if(ext==='obj')scene.add(new OBJLoader(manager).parse(new TextDecoder().decode(data)))
  else if(ext==='stl')scene.add(new Mesh(new STLLoader(manager).parse(data)))
  else if(ext==='ply')scene.add(new Mesh(new PLYLoader(manager).parse(data)))
  else if(ext==='3mf')scene.add(new ThreeMFLoader(manager).parse(data))
  else if(ext==='fbx')scene.add(new FBXLoader(manager).parse(data,''))
  else if(ext==='glb'||ext==='gltf'){
    let source:ArrayBuffer|string=data
    if(ext==='gltf'){
      const json=JSON.parse(new TextDecoder().decode(data)) as {buffers?:{uri?:string}[];images?:{uri?:string}[]}
      if([...(json.buffers||[]),...(json.images||[])].some(item=>item.uri&&!item.uri.startsWith('data:')))
        throw new Error('ملف glTF يستخدم ملفات جانبية. اجمع الموارد في GLB أو أرفق ملف GLB واحدًا.')
      source=JSON.stringify(json)
    }
    const object=await new Promise<Group>((resolve,reject)=>new GLTFLoader(manager).parse(source,'',gltf=>resolve(gltf.scene),reject))
    scene.add(object)
  }else throw new Error('صيغة نموذج ثلاثي الأبعاد غير مدعومة.')
  scene.updateMatrixWorld(true)
  let meshes=0
  scene.traverse(node=>{if((node as Mesh).isMesh)meshes++})
  if(!meshes)throw new Error('لا يحتوي الملف على شبكة ثلاثية الأبعاد قابلة للتحويل.')
  return scene
}
function write3mf(scene:Scene):Blob{
  const positions:Vector3[]=[],faces:{a:number;b:number;c:number;ca:number;cb:number;cc:number}[]=[],palette:string[]=[],byColor=new Map<string,number>()
  const indexFor=(color:Color)=>{
    const key=colorHex(color)
    let index=byColor.get(key)
    if(index===undefined){index=palette.length;palette.push(key);byColor.set(key,index)}
    return index
  }
  scene.traverse(node=>{
    const mesh=node as Mesh
    if(!mesh.isMesh)return
    const original=mesh.geometry as BufferGeometry
    if(!original.getAttribute('position'))return
    const geometry=original.index?original.toNonIndexed():original
    const attr=geometry.getAttribute('position'),vertexColor=geometry.getAttribute('color')
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material]
    const matrix=new Matrix4().copy(mesh.matrixWorld)
    const offset=positions.length,triCount=Math.floor(attr.count/3)
    if(positions.length+triCount*3>1_000_000)throw new Error('النموذج أكبر من حد التصدير الآمن (مليون رأس).')
    for(let tri=0;tri<triCount;tri++){
      const start=tri*3,group=geometry.groups.find(item=>start>=item.start&&start<item.start+item.count)
      const base=materialColor(materials[group?.materialIndex??0])
      const ids:number[]=[]
      for(let corner=0;corner<3;corner++){
        const index=start+corner
        positions.push(new Vector3().fromBufferAttribute(attr,index).applyMatrix4(matrix))
        const color=vertexColor?new Color(vertexColor.getX(index),vertexColor.getY(index),vertexColor.getZ(index)).multiply(base):base.clone()
        ids.push(indexFor(color))
      }
      faces.push({a:offset+start,b:offset+start+1,c:offset+start+2,ca:ids[0],cb:ids[1],cc:ids[2]})
    }
    if(geometry!==original)geometry.dispose()
  })
  if(!faces.length)throw new Error('لا توجد أوجه مثلثية لتصديرها.')
  const vertices=positions.map(v=>`<vertex x="${v.x}" y="${v.y}" z="${v.z}"/>`).join('')
  const materials=palette.map((color,i)=>`<base name="Material ${i+1}" displaycolor="${color}"/>`).join('')
  const triangles=faces.map(f=>`<triangle v1="${f.a}" v2="${f.b}" v3="${f.c}" pid="2" p1="${f.ca}" p2="${f.cb}" p3="${f.cc}"/>`).join('')
  const model=`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><basematerials id="2">${materials}</basematerials><object id="1" type="model" name="ALG-CONVERT"><mesh><vertices>${vertices}</vertices><triangles>${triangles}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`
  const content=`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`
  const rels=`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`
  const bytes=zipSync({'[Content_Types].xml':strToU8(content),'_rels/.rels':strToU8(rels),'3D/3dmodel.model':strToU8(model)},{level:1})
  return new Blob([bytes],{type:'model/3mf'})
}

export async function convertModel3d(file:File,ext:string,to:string):Promise<Blob>{
  const scene=await sceneFrom(file,ext)
  if(to==='3mf')return write3mf(scene)
  if(to==='obj')return new Blob([new OBJExporter().parse(scene)],{type:'text/plain;charset=utf-8'})
  if(to==='stl')return new Blob([new STLExporter().parse(scene,{binary:true})],{type:'model/stl'})
  if(to==='ply'){
    const result=await new Promise<ArrayBuffer>(resolve=>new PLYExporter().parse(scene,resolve,{binary:true,littleEndian:true}))
    return new Blob([result],{type:'application/octet-stream'})
  }
  if(to==='glb'||to==='gltf'){
    const result=await new GLTFExporter().parseAsync(scene,{binary:to==='glb',onlyVisible:true,truncateDrawRange:true})
    if(to==='glb'){
      if(!(result instanceof ArrayBuffer))throw new Error('تعذّر إنشاء GLB ثنائي صالح.')
      return new Blob([result],{type:'model/gltf-binary'})
    }
    return new Blob([JSON.stringify(result)],{type:'model/gltf+json'})
  }
  throw new Error('صيغة النموذج الهدف غير مدعومة.')
}
