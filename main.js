import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.181.2/build/three.module.js';
import { VRButton } from 'https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/webxr/VRButton.js';



import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/loaders/GLTFLoader.js';
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x84c9fa);
scene.fog = new THREE.FogExp2(0x84c9fa, 0.0008);

const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.08, 4500);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha:false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local');
// Leave GPU headroom for the XR compositor without changing desktop resolution.
renderer.xr.setFramebufferScaleFactor(1);
// Optional independent comparison of headset fixed foveation.
const noFoveation=new URLSearchParams(location.search).get('foveation')==='off';
if(noFoveation)renderer.xr.setFoveation(0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const vrButton=VRButton.createButton(renderer,{optionalFeatures:['local-floor','bounded-floor','hand-tracking']});
document.body.appendChild(vrButton);

scene.add(new THREE.HemisphereLight(0xd8edff, 0x637849, 2.1));
const sun = new THREE.DirectionalLight(0xfff2d4, 2.0);
sun.position.set(-200, 400, -250);
scene.add(sun);
scene.add(sun.target);
// Analytic sky/ground reflection environment, filtered once before VR.
let cabinEnvironment=null;
function prepareCabinEnvironment(){
 if(cabinEnvironment)return;
 const w=256,h=128,data=new Uint8Array(w*h*4);
 const sky=new THREE.Color(0x84c9fa),zenith=new THREE.Color(0x477dac),ground=new THREE.Color(0x454643),horizon=new THREE.Color(0xd4e3e8);
 const color=new THREE.Color(),dir=new THREE.Vector3(),lightDir=new THREE.Vector3(-200,400,-250).normalize();
 for(let y=0;y<h;y++){
  const lat=(y+.5)/h*Math.PI,up=Math.cos(lat),r=Math.sin(lat);
  for(let x=0;x<w;x++){
   const phi=(x+.5)/w*Math.PI*2;
   if(up>=0){color.copy(horizon).lerp(sky,Math.min(1,up*4)).lerp(zenith,up*.55);}else color.copy(horizon).lerp(ground,Math.min(1,-up*5));
   dir.set(-r*Math.cos(phi),up,r*Math.sin(phi));
   const glow=Math.pow(Math.max(0,dir.dot(lightDir)),32)*.55;
   color.r=Math.min(1,color.r+glow);color.g=Math.min(1,color.g+glow*.9);color.b=Math.min(1,color.b+glow*.7);
   const i=(y*w+x)*4;data[i]=Math.round(color.r*255);data[i+1]=Math.round(color.g*255);data[i+2]=Math.round(color.b*255);data[i+3]=255;
  }
 }
 const tex=new THREE.DataTexture(data,w,h,THREE.RGBAFormat);tex.colorSpace=THREE.LinearSRGBColorSpace;tex.mapping=THREE.EquirectangularReflectionMapping;tex.flipY=true;tex.needsUpdate=true;
 const pmrem=new THREE.PMREMGenerator(renderer);
 cabinEnvironment=pmrem.fromEquirectangular(tex);
 scene.environment=cabinEnvironment.texture;scene.environmentIntensity=.8;
 tex.dispose();pmrem.dispose();
}
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFShadowMap;
let cabinShadows=new URLSearchParams(location.search).get('shadows')!=='off',shadowHeld=false;
const sunOffset=new THREE.Vector3(-200,400,-250);
sun.castShadow=true;
const shadowSize=new URLSearchParams(location.search).get('shadowSize')==='1024'?1024:2048;
sun.shadow.mapSize.set(shadowSize,shadowSize);
sun.shadow.camera.left=-6;sun.shadow.camera.right=6;sun.shadow.camera.top=6;sun.shadow.camera.bottom=-6;
sun.shadow.camera.near=1;sun.shadow.camera.far=40;
sun.shadow.bias=-0.00015;sun.shadow.normalBias=0.015;
// PCF in r181 uses 17 depth comparisons with a radius in shadow-map texels.
// Compensate for doubled resolution and slightly soften the world-space filter.
sun.shadow.radius=shadowSize===2048?4.5:2;
sun.shadow.camera.updateProjectionMatrix();
function updateCabinSun(){
 sun.target.position.copy(plane.position);
 sun.position.copy(plane.position).addScaledVector(sunOffset,20/sunOffset.length());
 sun.target.updateMatrixWorld();sun.updateMatrixWorld();
 sun.shadow.autoUpdate=cabinShadows&&diagMode<4;
 sun.shadow.needsUpdate=cabinShadows&&diagMode<4;
}
function setCabinShadows(on){
 cabinShadows=on;
 importedCockpit.traverse(m=>{if(m.isMesh)m.receiveShadow=on&&m.userData.cabinOpaque===true;});
 cockpit.traverse(m=>{if(m.isMesh)m.receiveShadow=on;});
}
function markShadowMeshes(root){
 root.traverse(m=>{if(!m.isMesh)return;const mats=Array.isArray(m.material)?m.material:[m.material];
 const opaque=mats.every(mat=>!mat.transparent&&!(mat.transmission>0));
 m.userData.cabinOpaque=opaque;m.castShadow=opaque;m.receiveShadow=opaque&&cabinShadows;
 });
}

// Continuous procedural terrain, sampled consistently for geometry and clearance.
function hash(x,z) { const n=Math.sin(x*127.1+z*311.7)*43758.5453; return n-Math.floor(n); }
function noise(x,z) {
  const ix=Math.floor(x), iz=Math.floor(z); let u=x-ix,v=z-iz;
  u=u*u*(3-2*u); v=v*v*(3-2*v);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(ix,iz),hash(ix+1,iz),u),THREE.MathUtils.lerp(hash(ix,iz+1),hash(ix+1,iz+1),u),v);
}
let geoKey='';
try{geoKey=localStorage.getItem('linzKey')||'';}catch{}
const geoEnabled=!!geoKey;
const staticWorld=new URLSearchParams(location.search).get('world')==='static';
let initialWorldReady=false;
let worldLocked=false, warmupQueue=null, warmupIndex=0;
const desktopFlight=new URLSearchParams(location.search).get('desktop')==='1';
let flightStarted=desktopFlight;
const worldStatus=document.getElementById('worldStatus');
document.body.classList.add('world-loading');
if(geoEnabled){scene.fog.density=0.00010;camera.far=20000;camera.updateProjectionMatrix();}
const geoZoom=14, geoN=2**geoZoom, geoLat=-43.045, geoLon=171.632;
const geoX=(geoLon+180)/360*geoN;
const geoY=(1-Math.asinh(Math.tan(geoLat*Math.PI/180))/Math.PI)/2*geoN;
const geoSize=40075016.686*Math.cos(geoLat*Math.PI/180)/geoN;
const geoTiles=new Map(), farTiles=new Map();
let farActive=0, farCenter='', nearCenter='', nearBounds=null;
const nearDirty=new Set(),farDirty=new Set();
let terrainMs=0, terrainPeak=0, streamTimer=0;
let landWorker=null,workerId=0,workerBusy=0;
const workerRequests=new Map(),meshReady=[],textureReady=[];
try{if(geoEnabled&&typeof Worker!=='undefined'&&typeof OffscreenCanvas!=='undefined'){
 landWorker=new Worker('./terrain-worker.js?v=0.10.8');
 landWorker.onmessage=({data:m})=>{const p=workerRequests.get(m.id);if(!p)return;workerRequests.delete(m.id);p.cleanup();m.error?p.reject(Error(m.error)):p.resolve(m);};
 landWorker.onerror=()=>{landWorker?.terminate();landWorker=null;for(const p of workerRequests.values()){p.cleanup();p.reject(Error('Terrain worker unavailable'));}workerRequests.clear();};
}}catch{}
function workerCall(m,transfer=[],signal){
 return new Promise((resolve,reject)=>{
  if(!landWorker){reject(Error('Worker unavailable'));return;}
  if(signal?.aborted){reject(Error('Aborted'));return;}
  const id=++workerId;
  const abort=()=>{landWorker?.postMessage({type:'cancel',id});workerRequests.delete(id);reject(Error('Aborted'));};
  const cleanup=()=>signal?.removeEventListener('abort',abort);
  signal?.addEventListener('abort',abort,{once:true});workerRequests.set(id,{resolve,reject,cleanup});
  try{landWorker.postMessage({...m,id},transfer);}catch(e){workerRequests.delete(id);cleanup();reject(e);}
 });
}
async function decodeTerrain(bmp,t,isFar){
 if(landWorker){
  const r=await workerCall({type:'decode',bitmap:bmp},[bmp],t.abort.signal);
  return r;
 }
 const cv=document.createElement('canvas');cv.width=bmp.width;cv.height=bmp.height;
 const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(bmp,0,0);bmp.close();
 const rgba=ctx.getImageData(0,0,cv.width,cv.height).data,values=new Float32Array(cv.width*cv.height);let min=Infinity,max=-Infinity;
 for(let i=0;i<values.length;i++){const h=rgba[i*4]*256+rgba[i*4+1]+rgba[i*4+2]/256-32768;values[i]=h;min=Math.min(min,h);max=Math.max(max,h);}
 return {dem:{w:cv.width,h:cv.height,values},min,max};
}
function isCurrent(t,isFar){return (isFar?farTiles:geoTiles).get(t.id)===t;}
function storeDEM(t,isFar){landWorker?.postMessage({type:'store',key:t.id,far:isFar,dem:t.dem});}
function scheduleMesh(t,isFar){
 const version=t.meshVersion||0;t.meshPending=true;workerBusy++;
 workerCall({type:'mesh',x:t.x,y:t.y,n:t.mesh.geometry.parameters.widthSegments,far:isFar,bounds:nearBounds,ground:geoGround},[],t.abort.signal)
 .then(r=>{if(isCurrent(t,isFar)&&version===(t.meshVersion||0))meshReady.push({t,isFar,version,r});})
 .catch(()=>{if(isCurrent(t,isFar))(isFar?farDirty:nearDirty).add(t);})
 .finally(()=>{t.meshPending=false;workerBusy--;});
}
function installPhoto(t,isFar,source,level){
 return new Promise(resolve=>{textureReady.push({t,isFar,source,level,resolve});});
}
// Reusable GPU allocations. Source pixels are staged into a non-rendered DataTexture.
const hdZoom=new URLSearchParams(location.search).get('hd')==='17'?17:16;
const hdSize=256*2**(hdZoom-14);
const photoPools=new Map(),photoSpareTargets=new Map([[256,32],[hdSize,2]]);
const photoChunkBytes=64*1024;
let photoJob=null,photoBytesFrame=0,photoAllocFrame=0,photoLampUntil=0,photoMipFrame=0;
let stressMode=Number(new URLSearchParams(location.search).get('upload')||0)===1?1:0,stressHeld=false,stressRow=0,stressIndex=0,stressBytesFrame=0,stressTextures=[];
const stressData=new Uint8Array(256*256*4),stressStage=new THREE.DataTexture(stressData,256,256);
const stressOrigin=new THREE.Vector2(0,0);
const photoStage=new THREE.DataTexture(new Uint8Array(photoChunkBytes),1,1);
const photoDst=new THREE.Vector2();
function poolFor(w,h){const key=w+'x'+h;let p=photoPools.get(key);if(!p){p=[];photoPools.set(key,p);}return p;}
function allocatePhoto(w,h){
 const tex=new THREE.DataTexture(new Uint8Array(w*h*4),w,h,THREE.RGBAFormat);
 tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=false;tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true;
 tex.userData.pooledPhoto=true;renderer.initTexture(tex);photoAllocFrame+=w*h*4;return tex;
}
function releasePhoto(tex){
 if(!tex)return;
 if(!tex.userData.pooledPhoto){tex.dispose();return;}
 const p=poolFor(tex.image.width,tex.image.height),cap=photoSpareTargets.get(tex.image.width)||2;
 if(p.length<cap)p.push(tex);else tex.dispose();
}
function beginPhoto(job){
 const {t,isFar,source}=job;
 if(!isCurrent(t,isFar)){source.close?.();job.resolve(false);return null;}
 let data,w,h;
 if(source.rgba){data=source.rgba;w=source.w;h=source.h;}
 else{w=source.width;h=source.height;const cv=document.createElement('canvas');cv.width=w;cv.height=h;const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(source,0,0);source.close?.();data=cx.getImageData(0,0,w,h).data;}
 const tex=poolFor(w,h).pop()||(!initialWorldReady?allocatePhoto(w,h):null);
 if(!tex){job.resolve(false);geoError='GPU photo pool exhausted '+w+'x'+h;return null;}
 return {...job,data,w,h,tex,row:0};
}
function processPhoto(){
 if(!photoJob){if(!textureReady.length)return false;const job=textureReady.shift();try{photoJob=beginPhoto(job);}catch(e){job.source.close?.();job.resolve(false);geoError='Photo: '+e.message;}if(!photoJob)return true;}
 const j=photoJob;
 if(!isCurrent(j.t,j.isFar)){releasePhoto(j.tex);j.resolve(false);photoJob=null;return true;}
 try{
  const stride=j.w*4,rows=Math.min(j.h-j.row,Math.max(1,Math.floor(photoChunkBytes/stride)));
  // Canvas/worker rows are top-down; GPU UV origin is bottom-up.
  const data=photoStage.image.data;
  for(let r=0;r<rows;r++){const src=(j.h-1-j.row-r)*stride;data.set(j.data.subarray(src,src+stride),r*stride);}
  photoStage.image.width=j.w;photoStage.image.height=rows;
  photoDst.set(0,j.row);
  // Three r181 generates mipmaps on level-zero copy only if generateMipmaps is true.
  j.tex.generateMipmaps=j.row+rows===j.h;
  renderer.copyTextureToTexture(photoStage,j.tex,null,photoDst);
  if(j.tex.generateMipmaps)photoMipFrame++;
  photoBytesFrame+=rows*stride;j.row+=rows;
  if(j.row===j.h){
   const t=j.t;
   if(t.mesh.material!==geoMat){const old=t.mesh.material.map;t.mesh.material.map=j.tex;
    if(!j.isFar&&j.level===hdZoom&&old?.image?.width===256)t.basePhoto=old;else if(old!==t.basePhoto)releasePhoto(old);
   }
   else t.mesh.material=new THREE.MeshBasicMaterial({map:j.tex});
   t.photo=true;t.photoZoom=j.level;
   // An HD request can finish after its tile has left the detail ring.
   if(!j.isFar&&j.level===hdZoom&&t.basePhoto&&nearBounds&&(t.x<nearBounds.x0+2||t.x>nearBounds.x0+4||t.y<nearBounds.y0+2||t.y>nearBounds.y0+4)){t.mesh.material.map=t.basePhoto;t.basePhoto=null;t.photoZoom=14;releasePhoto(j.tex);j.resolve(false);}else j.resolve(true);photoJob=null;
  }
 }catch(e){releasePhoto(j.tex);j.resolve(false);photoJob=null;geoError='GPU photo: '+e.message;}
 return true;
}
// Repeat transfers to preallocated, non-visible textures, using the same copy path.
function warmStress(){
 if(stressTextures.length>=2)return false;
 stressTextures.push(allocatePhoto(256,256));return true;
}
function runStress(){
 if(!stressMode||!renderer.xr.isPresenting||!initialWorldReady||stressTextures.length!==2)return;
 const tex=stressTextures[stressIndex],rows=stressMode===1?64:256;
 // Change pixels each submission so this is a real changing upload workload.
 stressData.fill((stressIndex*97+stressRow+Math.floor(performance.now()))&255,0,rows*1024);
 stressStage.image.height=rows;stressOrigin.set(0,stressRow);
 tex.generateMipmaps=stressRow+rows===256;
 renderer.copyTextureToTexture(stressStage,tex,null,stressOrigin);
 stressBytesFrame=rows*1024;photoBytesFrame+=stressBytesFrame;
 if(tex.generateMipmaps){photoMipFrame++;stressRow=0;stressIndex=1-stressIndex;}else stressRow+=rows;
}
function warmPhotoPool(){
 if(!geoEnabled||staticWorld)return false;
 for(const [size,count] of photoSpareTargets){const p=poolFor(size,size);if(p.length<count){p.push(allocatePhoto(size,size));return true;}}
 return false;
}
function queueFar(t){if(t){t.meshVersion=(t.meshVersion||0)+1;farDirty.add(t);}}
function queueNear(t){if(t){t.meshVersion=(t.meshVersion||0)+1;nearDirty.add(t);}}
function processTerrainWork(){
 // One GPU-facing installation per frame; network and worker jobs are asynchronous.
 if(photoJob||textureReady.length){processPhoto();return;}
 if(meshReady.length){
  const {t,isFar,version,r}=meshReady.shift();
  if(isCurrent(t,isFar)&&version===(t.meshVersion||0)){
   const g=t.mesh.geometry,p=g.attributes.position;for(let i=0;i<r.heights.length;i++)p.setY(i,r.heights[i]);
   if(r.indices)g.setIndex(new THREE.BufferAttribute(r.indices,1));p.needsUpdate=true;g.computeBoundingSphere();
  }
 }
 let submitted=0;
 for(const [dirty,isFar] of [[nearDirty,false],[farDirty,true]]){
  for(const t of dirty){
   if(submitted>=2||workerBusy>=3)return;
   if(t.meshPending)continue;
   dirty.delete(t);if(!isCurrent(t,isFar))continue;
   if(landWorker)scheduleMesh(t,isFar);else (isFar?rebuildFar:rebuildGeoMesh)(t);
   submitted++;
  }
 }
}
let geoSpawnPending=geoEnabled;
let geoGround=0, geoActive=0, geoFailed=0, detailActive=0, geoError='';
function geoHeight(x,z){
  const tx=geoX+x/geoSize,ty=geoY+(z-180)/geoSize;
  const tile=geoTiles.get(Math.floor(tx)+','+Math.floor(ty));
  return tile?.dem?sampleDEM(tile.dem,tx-Math.floor(tx),ty-Math.floor(ty)):(farSample(tx,ty)??geoGround);
}
function terrainHeight(x,z) {
  if(geoEnabled)return geoHeight(x,z);
  const hills=52*noise(x/260,z/260)+15*noise(x/95,z/95);
  const mountain= Math.pow(noise(x/700+8,z/700+4),2)*220;
  const blend=THREE.MathUtils.smoothstep(Math.hypot(x,z-180),140,420);
  const raw=-12+blend*(hills+mountain+125*Math.exp(-((x-330)**2+(z+550)**2)/180000));
  const riverX=420+180*Math.sin(z/430)+70*Math.sin(z/170);
  const valley=1-THREE.MathUtils.smoothstep(Math.abs(x-riverX),12,160);
  return THREE.MathUtils.lerp(raw,-15,valley);
}
const terrainMat=new THREE.MeshLambertMaterial({vertexColors:true});
 // World-space procedural farmland; no additional textures or geometry.
terrainMat.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTerrainWorld;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainWorld = (modelMatrix * vec4(position, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTerrainWorld;
float landHash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float landNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(landHash(i),landHash(i+vec2(1,0)),f.x),mix(landHash(i+vec2(0,1)),landHash(i+vec2(1,1)),f.x),f.y);
}
`).replace('#include <color_fragment>', `#include <color_fragment>
vec2 p=vTerrainWorld.xz;
vec2 q=mat2(0.94,-0.342,0.342,0.94)*p;
q+=vec2(landNoise(p/310.0),landNoise(p/290.0+17.0))*35.0;
vec2 cell=q/vec2(145.0,105.0);
vec2 id=floor(cell), uv=fract(cell);
float r=landHash(id);
vec3 pasture=mix(vec3(0.72,0.91,0.56),vec3(1.15,1.08,0.66),r);
pasture=mix(pasture,vec3(0.66,0.48,0.25),smoothstep(0.77,0.93,r));
vec2 edge=min(uv,1.0-uv)*vec2(145.0,105.0);
float d=min(edge.x,edge.y);
float border=smoothstep(0.6,2.4+fwidth(d),d);
float farm=1.0-smoothstep(35.0,100.0,vTerrainWorld.y);
float rows=sin(q.y*2.0)*0.5+0.5;
float rowDetail=(1.0-smoothstep(0.3,1.5,fwidth(q.y)))*0.12;
vec3 fieldColor=pasture*(0.94+rows*rowDetail);
fieldColor=mix(vec3(0.54,0.65,0.38),fieldColor,border);
float detail=(landNoise(p*0.65)-0.5)*0.22*(1.0-smoothstep(0.4,2.0,length(fwidth(p))));
diffuseColor.rgb*=mix(vec3(1.0),fieldColor,farm)*(1.0+detail);
float riverX=420.0+180.0*sin(p.y/430.0)+70.0*sin(p.y/170.0);
float rd=abs(p.x-riverX);
float water=1.0-smoothstep(10.0,15.0+fwidth(rd),rd);
float bank=1.0-smoothstep(15.0,23.0+fwidth(rd),rd);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.34,0.30,0.19),bank);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.045,0.24,0.34),water);
float roadX=-190.0+95.0*sin(p.y/380.0)+40.0*sin(p.y/145.0);
float roadDist=abs(p.x-roadX);
float road=1.0-smoothstep(3.0,4.5+fwidth(roadDist),roadDist);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.16,0.16,0.15),road*(1.0-water));
float dash=(1.0-smoothstep(0.12,0.35+fwidth(roadDist),roadDist))*step(0.5,fract(p.y/12.0));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.65),dash*road*(1.0-water));
`);
};

const terrainSize=600, segments=40, chunks=new Map();
const green=new THREE.Color(0x659b49), light=new THREE.Color(0x9bb86a), rock=new THREE.Color(0x8b8977);
function makeChunk(cx,cz) {
  const g=new THREE.PlaneGeometry(terrainSize,terrainSize,segments,segments);
  g.rotateX(-Math.PI/2);
  const p=g.attributes.position, colors=new Float32Array(p.count*3), c=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+cx*terrainSize,z=p.getZ(i)+cz*terrainSize,h=terrainHeight(x,z);
    p.setY(i,h);
    const field=noise(x/180+12,z/180+7);
    c.copy(green).lerp(light,field).lerp(rock,THREE.MathUtils.smoothstep(h,55,120));
    c.toArray(colors,i*3);
  }
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));g.computeVertexNormals();
  const m=new THREE.Mesh(g,terrainMat);m.position.set(cx*terrainSize,0,cz*terrainSize);scene.add(m);return m;
}
let lastChunk='';
function updateTerrain(x,z){
  if(geoEnabled){updateGeo(x,z);return;}
  const cx=Math.round(x/terrainSize),cz=Math.round(z/terrainSize),center=cx+','+cz;
  if(center===lastChunk)return;lastChunk=center;
  const needed=new Set();
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
    const k=(cx+i)+','+(cz+j);needed.add(k);
    if(!chunks.has(k))chunks.set(k,makeChunk(cx+i,cz+j));
  }
  for(const [k,m] of chunks)if(!needed.has(k)){scene.remove(m);m.geometry.dispose();chunks.delete(k);}
}
// In online mode use the same projection for imagery, mesh and collision heights.
const geoMat=new THREE.MeshBasicMaterial({color:0x718e57});
function sampleDEM(d,u,v){
  const x=THREE.MathUtils.clamp(u*d.w-0.5,0,d.w-1),y=THREE.MathUtils.clamp(v*d.h-0.5,0,d.h-1);
  const a=Math.floor(x),b=Math.floor(y),c=Math.min(a+1,d.w-1),e=Math.min(b+1,d.h-1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(d.values[b*d.w+a],d.values[b*d.w+c],x-a),THREE.MathUtils.lerp(d.values[e*d.w+a],d.values[e*d.w+c],x-a),y-b);
}
// Shared edge samples: every tile touching a vertex uses exactly the same height.
function sharedGeoHeight(tx,ty){
  const ix=Math.round(tx),iy=Math.round(ty);
  const xs=Math.abs(tx-ix)<1e-6?[ix-1,ix]:[Math.floor(tx)];
  const ys=Math.abs(ty-iy)<1e-6?[iy-1,iy]:[Math.floor(ty)];
  let sum=0,count=0;
  for(const x of xs)for(const y of ys){
    const d=geoTiles.get(x+','+y)?.dem;
    if(d){sum+=sampleDEM(d,tx-x,ty-y);count++;}
  }
  return count?sum/count:geoGround;
}
function rebuildGeoMesh(t){
  const p=t.mesh.geometry.attributes.position;
  // PlaneGeometry's regular 49 x 49 grid, north to south.
  const n=t.mesh.geometry.parameters.widthSegments;
  for(let i=0;i<p.count;i++){
    const u=(i%(n+1))/n,v=Math.floor(i/(n+1))/n;
    const edge=u===0||u===1||v===0||v===1;
    p.setY(i,edge?(nearBoundaryHeight(t.x+u,t.y+v)??sharedGeoHeight(t.x+u,t.y+v)):t.dem?sampleDEM(t.dem,u,v):geoGround);
  }
  p.needsUpdate=true;t.mesh.geometry.computeBoundingSphere();
}
function refreshGeoNeighbors(x,y){
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const t=geoTiles.get((x+dx)+','+(y+dy));if(t)queueNear(t);
  }
}
// z12 background tiles: four times wider than the z14 near tiles.
// Each coarse cell corresponds to exactly one near tile; omit covered cells.
const farFactor=4, farSegments=24;
function farSample(tx,ty){
  const fx=tx/farFactor,fy=ty/farFactor,ix=Math.round(fx),iy=Math.round(fy);
  const xs=Math.abs(fx-ix)<1e-7?[ix-1,ix]:[Math.floor(fx)];
  const ys=Math.abs(fy-iy)<1e-7?[iy-1,iy]:[Math.floor(fy)];
  let sum=0,n=0;
  for(const x of xs)for(const y of ys){
    const d=farTiles.get(x+','+y)?.dem;
    if(d){sum+=sampleDEM(d,fx-x,fy-y);n++;}
  }
  return n?sum/n:null;
}
function farEdgeHeight(tx,ty,vertical){
  const subdivisions=farSegments/farFactor;
  const coord=vertical?ty:tx, k=Math.floor(coord*subdivisions+1e-7), f=coord*subdivisions-k;
  const a=vertical?farSample(tx,k/subdivisions):farSample(k/subdivisions,ty);
  const b=vertical?farSample(tx,(k+1)/subdivisions):farSample((k+1)/subdivisions,ty);
  if(a===null||b===null)return a??b;
  return THREE.MathUtils.lerp(a,b,THREE.MathUtils.clamp(f,0,1));
}
function nearBoundaryHeight(tx,ty){
  if(!nearBounds)return null;
  const b=nearBounds;
  if(Math.abs(tx-b.x0)<1e-7||Math.abs(tx-b.x1)<1e-7)return farEdgeHeight(tx,ty,true);
  if(Math.abs(ty-b.y0)<1e-7||Math.abs(ty-b.y1)<1e-7)return farEdgeHeight(tx,ty,false);
  return null;
}
function rebuildFar(t){
  const g=t.mesh.geometry,p=g.attributes.position,n=farSegments;
  for(let i=0;i<p.count;i++){
    const u=(i%(n+1))/n,v=Math.floor(i/(n+1))/n;
    p.setY(i,farSample((t.x+u)*4,(t.y+v)*4)??geoGround);
  }
  const idx=[],b=nearBounds;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const tx=t.x*4+(x+0.5)*farFactor/n,ty=t.y*4+(y+0.5)*farFactor/n;
    if(b&&tx>=b.x0&&tx<b.x1&&ty>=b.y0&&ty<b.y1)continue;
    const a=y*(n+1)+x,c=a+n+1;
    idx.push(a,c,a+1,c,c+1,a+1);
  }
  g.setIndex(idx);p.needsUpdate=true;g.computeBoundingSphere();
}
function refreshNearBorder(){
  if(!nearBounds)return;
  const b=nearBounds;
  for(const t of geoTiles.values())if(t.x===b.x0||t.x===b.x1-1||t.y===b.y0||t.y===b.y1-1)queueNear(t);
}
async function loadFar(t){
  farActive++;t.state='loading';
  const path='12/'+t.x+'/'+t.y+'.png';
  const r=await Promise.allSettled([
    tileImage('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+path,t.abort.signal),
    tileImage('https://basemaps.linz.govt.nz/v1/tiles/aerial/3857/'+path+'?api='+encodeURIComponent(geoKey),t.abort.signal)
  ]);
  try{
    if(farTiles.get(t.id)!==t){for(const a of r)if(a.status==='fulfilled')a.value.close();return;}
    if(r[0].status==='fulfilled'){
      const decoded=await decodeTerrain(r[0].value,t,true);if(!isCurrent(t,true)){if(r[1].status==='fulfilled')r[1].value.close();return;}
      t.dem=decoded.dem;storeDEM(t,true);
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const k=farTiles.get((t.x+dx)+','+(t.y+dy));if(k)queueFar(k);}
      refreshNearBorder();
    }
    if(r[1].status==='fulfilled'){
      await installPhoto(t,true,r[1].value,12);
    }
    t.state=r.every(a=>a.status==='fulfilled')?'ready':'partial';
  }catch(e){t.state='partial';}finally{farActive--;}
}
function updateFar(cx,cy){
  const fx=Math.floor(cx/4),fy=Math.floor(cy/4),key=fx+','+fy;
  if(key!==farCenter){
    farCenter=key;const need=new Set();
    for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++){
      const x=fx+dx,y=fy+dy,id=x+','+y;need.add(id);
      if(!farTiles.has(id)){
        const g=new THREE.PlaneGeometry(geoSize*4,geoSize*4,farSegments,farSegments);g.rotateX(-Math.PI/2);
        const mesh=new THREE.Mesh(g,geoMat);mesh.position.set((x*4+2-geoX)*geoSize,0,(y*4+2-geoY)*geoSize+180);scene.add(mesh);
        const t={id,x,y,mesh,state:'queued',abort:new AbortController()};farTiles.set(id,t);rebuildFar(t);
      }
    }
    for(const [id,t] of farTiles)if(!need.has(id)){t.abort.abort();scene.remove(t.mesh);t.mesh.geometry.dispose();if(t.mesh.material!==geoMat){releasePhoto(t.mesh.material.map);t.mesh.material.dispose();}farTiles.delete(id);landWorker?.postMessage({type:'drop',far:true,key:id});}
    for(const t of farTiles.values())queueFar(t);
  }
  if(farActive<2){const q=[...farTiles.values()].filter(t=>t.state==='queued').sort((a,b)=>Math.hypot(a.x-fx,a.y-fy)-Math.hypot(b.x-fx,b.y-fy));while(farActive<2&&q.length)loadFar(q.shift());}
}
async function tileImage(url,signal){
  const res=await fetch(url,{signal});if(!res.ok)throw Error('Tile HTTP '+res.status);
  return createImageBitmap(await res.blob(),{colorSpaceConversion:'none'});
}
function geoSummary(){
  const tiles=[...geoTiles.values()], dem=tiles.filter(t=>t.dem), photo=tiles.filter(t=>t.photo), hd=tiles.filter(t=>t.detail==='ready');
  let lo=Infinity,hi=-Infinity;
  for(const t of dem){lo=Math.min(lo,t.min);hi=Math.max(hi,t.max);}
  return 'DEM '+dem.length+'/'+tiles.length+' | HD '+hd.length+' | FAR '+[...farTiles.values()].filter(t=>t.state==='ready').length+'/'+farTiles.size+' | '+(landWorker?'WORKER':'MAIN')+' Q '+(nearDirty.size+farDirty.size+meshReady.length+textureReady.length);
}
async function upgradePhoto(t){
  detailActive++;t.detail='loading';
  const level=t.targetZoom||hdZoom, factor=2**(level-14);
  try{
    let source;
    if(landWorker)source=await workerCall({type:'photo',level,factor,x:t.x,y:t.y,key:geoKey},[],t.abort.signal);
    else{
      const cv=document.createElement('canvas');cv.width=cv.height=256*factor;const ctx=cv.getContext('2d');
      for(let dy=0;dy<factor;dy++)for(let dx=0;dx<factor;dx++){const bmp=await tileImage('https://basemaps.linz.govt.nz/v1/tiles/aerial/3857/'+level+'/'+(t.x*factor+dx)+'/'+(t.y*factor+dy)+'.png?api='+encodeURIComponent(geoKey),t.abort.signal);ctx.drawImage(bmp,dx*256,dy*256,256,256);bmp.close();}
      source=cv;
    }
    if(!isCurrent(t,false))return;
    const installed=await installPhoto(t,false,source,level);t.detail=installed?'ready':(t.photoZoom===14&&nearBounds&&(t.x<nearBounds.x0+2||t.x>nearBounds.x0+4||t.y<nearBounds.y0+2||t.y>nearBounds.y0+4)?undefined:'failed');
  }catch(e){t.detail='failed';if(!t.abort.signal.aborted)geoError='HD: '+e.message;}finally{detailActive--;}
}
async function loadGeo(t){
  geoActive++;t.state='loading';
  const path=geoZoom+'/'+t.x+'/'+t.y+'.png';
  const results=await Promise.allSettled([
    tileImage('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+path,t.abort.signal),
    tileImage('https://basemaps.linz.govt.nz/v1/tiles/aerial/3857/'+path+'?api='+encodeURIComponent(geoKey),t.abort.signal)
  ]);
  try{
    if(!geoTiles.has(t.id)||geoTiles.get(t.id)!==t){for(const r of results)if(r.status==='fulfilled')r.value.close();return;}
    if(results[0].status==='fulfilled'){
      const decoded=await decodeTerrain(results[0].value,t,false);if(!isCurrent(t,false)){if(results[1].status==='fulfilled')results[1].value.close();return;}
      t.dem=decoded.dem;t.min=decoded.min;t.max=decoded.max;storeDEM(t,false);refreshGeoNeighbors(t.x,t.y);
      if(t.x===Math.floor(geoX)&&t.y===Math.floor(geoY)){
        geoGround=geoHeight(0,180);
        if(geoSpawnPending){geoSpawnPending=false;reset();}
      }
    }
    if(results[1].status==='fulfilled'){
      await installPhoto(t,false,results[1].value,14);
    }
    if(t.x===Math.floor(geoX)&&t.y===Math.floor(geoY)&&geoSpawnPending){geoSpawnPending=false;reset();}
    t.state=results.every(r=>r.status==='fulfilled')?'ready':'partial';if(t.state==='partial'){geoFailed++;geoError=results.map((r,i)=>r.status==='rejected'?(i===0?'DEM: ':'IMG: ')+r.reason.message:'').filter(Boolean).join(' / ');}
  }catch{t.state='partial';geoFailed++;if(t.x===Math.floor(geoX)&&t.y===Math.floor(geoY)&&geoSpawnPending){geoSpawnPending=false;reset();}}finally{geoActive--;}
}
function checkStaticWorld(){
  if(initialWorldReady)return;
  if(!modelsSettled||!handModelsSettled){worldStatus.textContent='Загрузка GLB кабины, экстерьера и рук…';return;}
  const settled=t=>t.state==='ready'||t.state==='partial';
  const near=[...geoTiles.values()],far=[...farTiles.values()];
  const cx=Math.floor(geoX),cy=Math.floor(geoY);
  const hd=near.filter(t=>Math.abs(t.x-cx)<=1&&Math.abs(t.y-cy)<=1&&t.photo);
  const loaded=near.filter(settled).length+far.filter(settled).length;
  const total=geoEnabled?98:0;
  const pending=nearDirty.size+farDirty.size+meshReady.length+textureReady.length+workerBusy+workerRequests.size+(photoJob?1:0);
  const ready=!geoEnabled||(!geoSpawnPending&&near.length===49&&far.length===49&&loaded===98&&hd.every(t=>t.detail==='ready'||t.detail==='failed')&&!geoActive&&!farActive&&!detailActive&&!pending);
  if(!ready){worldStatus.textContent='Загрузка '+loaded+'/'+total+' · HD '+hd.filter(t=>t.detail==='ready').length+'/'+hd.length+' · очередь '+pending+(photoJob?' · GPU '+Math.round(100*photoJob.row/photoJob.h)+'%':'')+' · requests '+(geoActive+farActive+detailActive);return;}
  // Environment is generated once, before shader/texture warmup and before VR.
  prepareCabinEnvironment();
  // Warm up every texture, even when it is outside the initial camera frustum.
  if(!warmupQueue){const textures=new Set([...near,...far].map(t=>t.mesh.material.map).filter(Boolean));importedCockpit.traverse(m=>{if(m.isMesh)for(const mat of (Array.isArray(m.material)?m.material:[m.material]))for(const v of Object.values(mat))if(v?.isTexture)textures.add(v);});warmupQueue=[...textures];warmupIndex=0;}
  if(warmupIndex<warmupQueue.length){renderer.initTexture(warmupQueue[warmupIndex++]);worldStatus.textContent='STATIC WORLD: GPU '+warmupIndex+'/'+warmupQueue.length;return;}
  if(warmStress()){worldStatus.textContent='GPU: upload test buffers';return;}
  if(warmPhotoPool()){worldStatus.textContent='GPU: резерв текстур';return;}
  // Upload geometry and compile shaders for every terrain mesh before the flight.
  const meshes=geoEnabled?[...near,...far].map(t=>t.mesh):[...chunks.values()];
  importedCockpit.traverse(m=>{if(m.isMesh)meshes.push(m);});
  const flags=meshes.map(m=>m.frustumCulled);for(const m of meshes)m.frustumCulled=false;
  try{for(const h of handStates){h.root.visible=handsEnabled;h.glove.visible=true;h.tracked.visible=true;if(h.skin)h.skin.visible=true;}for(const g of grabs)g.indicator.visible=true;seatMarker.visible=true;drawStats();updateCabinSun();const requestedShadows=cabinShadows;setCabinShadows(true);updateCabinSun();renderer.compile(scene,camera);renderer.render(scene,camera);setCabinShadows(false);updateCabinSun();renderer.compile(scene,camera);renderer.render(scene,camera);setCabinShadows(requestedShadows);updateCabinSun();graphGroup.visible=true;glyphMesh.visible=false;renderer.render(scene,camera);graphGroup.visible=false;glyphMesh.visible=true;}finally{meshes.forEach((m,i)=>m.frustumCulled=flags[i]);for(const h of handStates)h.root.visible=false;for(const g of grabs)g.indicator.visible=false;seatMarker.visible=false;}
  initialWorldReady=true;worldLocked=staticWorld;warmupQueue=null;photoLampUntil=0;
  if(staticWorld&&landWorker){landWorker.terminate();landWorker=null;}
  reset();lastTime=null;
  const failed=near.filter(t=>t.state==='partial').length+far.filter(t=>t.state==='partial').length+hd.filter(t=>t.detail==='failed').length;
  worldStatus.textContent=(staticWorld?'STATIC WORLD READY':'DYNAMIC WORLD READY')+' · '+loaded+' tiles · '+failed+' errors · streaming '+(staticWorld?'OFF':'ON');document.body.classList.remove('world-loading');
}
function updateGeo(x,z){
  const cx=Math.floor(geoX+x/geoSize),cy=Math.floor(geoY+(z-180)/geoSize),need=new Set();
  const changed=[];
  const center=cx+','+cy, moved=center!==nearCenter,oldBounds=nearBounds;
  if(moved){nearCenter=center;nearBounds={x0:cx-3,x1:cx+4,y0:cy-3,y1:cy+4};}
  for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++){
    const tx=cx+dx,ty=cy+dy,id=tx+','+ty;need.add(id);
    if(!geoTiles.has(id)){
      const g=new THREE.PlaneGeometry(geoSize,geoSize,24,24);g.rotateX(-Math.PI/2);
      const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,geoGround);
      const mesh=new THREE.Mesh(g,geoMat);mesh.position.set((tx+0.5-geoX)*geoSize,0,(ty+0.5-geoY)*geoSize+180);scene.add(mesh);
      geoTiles.set(id,{id,x:tx,y:ty,mesh,state:'queued',abort:new AbortController()});changed.push([tx,ty]);
    }
  }
  for(const [id,t] of geoTiles)if(!need.has(id)){t.abort.abort();scene.remove(t.mesh);t.mesh.geometry.dispose();if(t.mesh.material!==geoMat){releasePhoto(t.mesh.material.map);if(t.basePhoto&&t.basePhoto!==t.mesh.material.map)releasePhoto(t.basePhoto);t.mesh.material.dispose();}geoTiles.delete(id);landWorker?.postMessage({type:'drop',far:false,key:id});changed.push([t.x,t.y]);}
  if(moved){
    // Keep only the current 3x3 HD ring; downgrade immediately using the retained base image.
    for(const t of geoTiles.values())if((Math.abs(t.x-cx)>1||Math.abs(t.y-cy)>1)&&t.basePhoto&&t.photoZoom>=hdZoom){const hd=t.mesh.material.map;t.mesh.material.map=t.basePhoto;t.basePhoto=null;t.photoZoom=14;t.detail=undefined;releasePhoto(hd);}
    const intersects=(t,b)=>b&&t.x*4<b.x1&&(t.x+1)*4>b.x0&&t.y*4<b.y1&&(t.y+1)*4>b.y0;for(const t of farTiles.values())if(intersects(t,oldBounds)||intersects(t,nearBounds))queueFar(t);refreshNearBorder();}
  for(const [tx,ty] of changed)refreshGeoNeighbors(tx,ty);
  if(!geoSpawnPending)updateFar(cx,cy);
  const queue=[...geoTiles.values()].filter(t=>t.state==='queued').sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)-Math.hypot(b.x-cx,b.y-cy));
  while(geoActive<3&&queue.length)loadGeo(queue.shift());
  if(detailActive<1){const near=[...geoTiles.values()].filter(t=>t.photo&&t.detail!=='failed'&&t.detail!=='loading'&&Math.abs(t.x-cx)<=1&&Math.abs(t.y-cy)<=1&&t.photoZoom<hdZoom).sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)-Math.hypot(b.x-cx,b.y-cy));if(near.length){const t=near[0];t.targetZoom=hdZoom;upgradePhoto(t);}}
}
if(geoEnabled)updateGeo(0,180);else updateTerrain(0,180);
// Small grass airstrip in the flat starting valley.
const runway=new THREE.Mesh(new THREE.PlaneGeometry(22,260),new THREE.MeshLambertMaterial({color:0x526d39,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));
runway.rotation.x=-Math.PI/2;runway.position.set(0,-11.65,100);if(!geoEnabled)scene.add(runway);

const plane = new THREE.Group();
scene.add(plane);
const cockpit = new THREE.Group();
plane.add(cockpit);
const bodyMat = new THREE.MeshBasicMaterial({color:0x263d50});
const brightMat = new THREE.MeshBasicMaterial({color:0xeff2e5});
function part(geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  cockpit.add(mesh);
  return mesh;
}
// Cockpit follows the virtual aircraft, while WebXR head tracking remains independent.
part(new THREE.BoxGeometry(1.4, 0.32, 1.4), bodyMat, 0, -0.78, -0.85);
part(new THREE.BoxGeometry(0.09, 0.6, 2.3), brightMat, -0.84, -0.33, -1.05);
part(new THREE.BoxGeometry(0.09, 0.6, 2.3), brightMat, 0.84, -0.33, -1.05);
part(new THREE.BoxGeometry(1.65, 0.08, 0.08), brightMat, 0, -0.03, -1.83);
const nose = part(new THREE.ConeGeometry(0.45, 1.8, 6), brightMat, 0, -0.54, -2.45);
nose.rotation.x = -Math.PI / 2;
const reticleMat = new THREE.MeshBasicMaterial({ color: 0xffd97d });
part(new THREE.BoxGeometry(0.035, 0.25, 0.03), reticleMat, 0, 0.02, -2.0);
part(new THREE.BoxGeometry(0.30, 0.035, 0.03), reticleMat, 0, 0.02, -2.0);

const flightEl = document.getElementById('flight');
const inputEl = document.getElementById('input');
const messageEl = document.getElementById('message');
const hud = document.getElementById('hud');
let modelsSettled=false;
let modelStatus = 'Загрузка кабины…';
// GLB is authored facing +Z. Rotate to match the aircraft's -Z flight axis.
const importedCockpit = new THREE.Group();
importedCockpit.rotation.y = Math.PI;
// Align the left pilot's eye point with the camera rig.
importedCockpit.position.set(0.235, 0.38, 0.27);
// Preserve mipmaps, but improve oblique cockpit surface sampling.
const cockpitAF=renderer.capabilities.getMaxAnisotropy();
const cockpitFilter=Math.max(1,cockpitAF);
const cockpitLod={value:-0.5}; // Fixed cockpit base-color mip bias.
function installCockpitLod(mat){
 if(!mat.map||mat.userData.cockpitLodInstalled)return;
 mat.userData.cockpitLodInstalled=true;
 const previous=mat.onBeforeCompile;
 mat.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  shader.uniforms.cockpitLodBias=cockpitLod;
  const chunk=THREE.ShaderChunk.map_fragment.replace(/texture2D\s*\(\s*map\s*,\s*vMapUv\s*\)/g,'texture2D( map, vMapUv, cockpitLodBias )');
  shader.fragmentShader='uniform float cockpitLodBias;\n'+shader.fragmentShader.replace('#include <map_fragment>',chunk);
 };
 mat.customProgramCacheKey=()=> 'cockpit-map-lod-v1';
 mat.needsUpdate=true;
}
function sharpenCockpit(root){
 const textures=new Set();
 root.traverse(m=>{if(!m.isMesh)return;for(const mat of (Array.isArray(m.material)?m.material:[m.material])){
  installCockpitLod(mat);
  for(const slot of ['map','emissiveMap','normalMap','roughnessMap','metalnessMap','aoMap'])if(mat[slot]?.isTexture)textures.add(mat[slot]);
 }});
 for(const tex of textures){tex.anisotropy=cockpitFilter;tex.magFilter=THREE.LinearFilter;
  if(!tex.isCompressedTexture){tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;}
  tex.needsUpdate=true;
 }
}
// Keep the exterior independent of the cockpit, and report exact loader failures.
// SpeedNeedle pivot is at the dial centre; its local +Y points towards zero.
// Dial face is rotated 180 degrees about Y relative to the needle, so local +Z
// rotation moves the tip clockwise as seen by the pilot.
let speedNeedle=null;
const needleZero=new THREE.Quaternion(),needleSpin=new THREE.Quaternion(),needleAxis=new THREE.Vector3(0,0,1);
// Calibrated against the non-linear tick marks on Cockpit_03's actual dial (knots).
const speedDial=[[0,0],[20,12],[30,39],[40,72],[50,108],[60,144],[70,177],[80,210],[90,240],[100,270],[110,298],[120,324],[130,346]];
function updateSpeedNeedle(){
 if(!speedNeedle)return;
 const k=THREE.MathUtils.clamp(speed*1.94384449,0,130);
 let i=1;while(i<speedDial.length-1&&k>speedDial[i][0])i++;
 const a=speedDial[i-1],b=speedDial[i],deg=THREE.MathUtils.lerp(a[1],b[1],(k-a[0])/(b[0]-a[0]));
 needleSpin.setFromAxisAngle(needleAxis,THREE.MathUtils.degToRad(deg));
 speedNeedle.quaternion.copy(needleZero).multiply(needleSpin);
}
// Instrument transforms calibrated from Cockpit_03 GLB node orientations and dial artwork.
const instrumentNames=['Cylinder006','AltitudeNeedle','I_alt_arrow_10K','I_vert_speed','Throttle','Cylinder011','Stick'];
const instruments=new Map();
// Independently grab stick with left optical hand and throttle with right.
let inputMode='controllers',handGrabbed=false,handTrackingAvailable=false;
let filteredRoll=0,filteredPitch=0;
const classicFlight=new URLSearchParams(location.search).get('flight')==='classic';
const grabBox=new THREE.Box3(),grabSize=new THREE.Vector3(),grabLocal=new THREE.Vector3();
const gripWrist=new THREE.Vector3(),gripFinger=new THREE.Vector3(),gripThumb=new THREE.Vector3(),gripIndex=new THREE.Vector3();
const grabPoint=new THREE.Vector3(),grabAnchor=new THREE.Vector3(),candidateAnchor=new THREE.Vector3();
const throttleAxis=new THREE.Vector3(),axisOrigin=new THREE.Vector3(),axisEnd=new THREE.Vector3();
const gripGeometry=new THREE.SphereGeometry(.021,12,8);
function makeGrab(side,names){
 const mat=new THREE.MeshBasicMaterial({color:0x62b7ff,transparent:true,opacity:.65,depthWrite:false});
 const indicator=new THREE.Mesh(gripGeometry,mat);indicator.visible=false;indicator.frustumCulled=false;
 return {side,names,indicator,mat,grabbed:false,armed:true,start:new THREE.Vector3(),startPower:0,selected:null,axis:new THREE.Vector3()};
}
const stickGrab=makeGrab('left',['Stick']),throttleGrab=makeGrab('right',['Throttle','Cylinder011']);
const grabs=[stickGrab,throttleGrab];
// Aircraft-local seat adjustment handle; never parent it to the moving XR rig.
const seatDefault=new THREE.Vector3(0,.9,.25);
const seatMarkerMat=new THREE.MeshBasicMaterial({color:0x62b7ff,transparent:true,opacity:.8,depthWrite:false});
const seatMarker=new THREE.Mesh(new THREE.SphereGeometry(.017,12,8),seatMarkerMat);
seatMarker.position.set(0,.79,-.28);seatMarker.visible=false;seatMarker.frustumCulled=false;
plane.add(seatMarker);
let seatSide=null,seatArmed={left:false,right:false};
const seatPinch=new THREE.Vector3(),seatWorld=new THREE.Vector3(),seatAnchor=new THREE.Vector3();
const seatStartQ=new THREE.Quaternion(),seatCurrentQ=new THREE.Quaternion(),seatDeltaQ=new THREE.Quaternion();
const seatEuler=new THREE.Euler(0,0,0,'YXZ');
const seatY=new THREE.Vector3(0,1,0),seatOffset=new THREE.Vector3(),seatNext=new THREE.Vector3();
let seatStartYaw=0;
const seatStartPosition=new THREE.Vector3(),seatStartPinch=new THREE.Vector3(),seatScaledPinch=new THREE.Vector3();
function releaseSeat(){seatSide=null;seatArmed.left=seatArmed.right=false;seatMarker.visible=false;}
function updateSeatGrip(frame,space,left,right){
 seatMarker.visible=!!(left||right);seatMarkerMat.color.setHex(0x62b7ff);
 if(!seatMarker.visible){releaseSeat();return false;}
 // Keep seat and flight-control grabs mutually exclusive while adjusting.
 if(grabs.some(g=>g.grabbed)){seatArmed.left=seatArmed.right=false;return false;}
 seatAnchor.copy(seatMarker.position);
 for(const side of ['left','right']){
  if(seatSide&&seatSide!==side)continue;
  const src=side==='left'?left:right;
  if(!src){seatArmed[side]=false;if(seatSide===side)seatSide=null;continue;}
  const hand=src.hand;
  const wrist=hand.get('wrist'),pose=wrist?frame.getJointPose(wrist,space):null;
  if(!pose||!sampleJoint(frame,space,hand,'thumb-tip',gripThumb)||!sampleJoint(frame,space,hand,'index-finger-tip',gripIndex)){
   seatArmed[side]=false;if(seatSide===side)seatSide=null;continue;
  }
  const pinch=gripThumb.distanceTo(gripIndex);
  seatPinch.copy(gripThumb).lerp(gripIndex,.5);
  seatWorld.copy(seatPinch).applyQuaternion(cameraRig.quaternion).add(cameraRig.position);
  const near=seatWorld.distanceTo(seatAnchor)<.085;
  if(pinch>.045){seatArmed[side]=true;if(seatSide===side)seatSide=null;}
  if(near&&!seatSide)seatMarkerMat.color.setHex(0xffd24d);
  const q=pose.transform.orientation;seatCurrentQ.set(q.x,q.y,q.z,q.w);
  if(!seatSide&&near&&seatArmed[side]&&pinch<.028){
   seatSide=side;seatArmed[side]=false;seatStartQ.copy(seatCurrentQ);
   seatStartYaw=cameraRig.rotation.y;seatOffset.copy(seatWorld);seatStartPosition.copy(cameraRig.position);seatStartPinch.copy(seatPinch);
  }
  if(seatSide===side){
   // Inverse hand motion keeps the initial pinch point fixed in aircraft space.
   seatDeltaQ.copy(seatStartQ).invert();seatDeltaQ.premultiply(seatCurrentQ);
   seatEuler.setFromQuaternion(seatDeltaQ,'YXZ');
   const yaw=THREE.MathUtils.clamp(seatStartYaw-seatEuler.y*.65,-Math.PI/4,Math.PI/4);
   cameraRig.quaternion.setFromAxisAngle(seatY,yaw);
   seatScaledPinch.copy(seatStartPinch).lerp(seatPinch,.65);
   seatNext.copy(seatScaledPinch).applyQuaternion(cameraRig.quaternion).negate().add(seatOffset);
   cameraRig.position.set(THREE.MathUtils.clamp(seatNext.x,-.35,.35),THREE.MathUtils.clamp(seatNext.y,.65,1.15),THREE.MathUtils.clamp(seatNext.z,-.05,.60));
   cameraRig.updateMatrixWorld(true);seatMarkerMat.color.setHex(0x34e67b);
   for(const g of grabs){g.armed=false;g.indicator.visible=false;}
   return true;
  }
 }
 return false;
}
function releaseStick(){
 for(const g of grabs){g.grabbed=false;g.armed=false;g.selected=null;g.indicator.visible=false;}
 releaseSeat();handGrabbed=false;filteredRoll=filteredPitch=0;
}
function sampleJoint(frame,space,hand,name,out){
 const joint=hand.get(name),pose=joint?frame.getJointPose(joint,space):null;
 if(!pose)return false;const p=pose.transform.position;out.set(p.x,p.y,p.z);return true;
}
function anchorFor(a,out){out.copy(a.handle);a.node.localToWorld(out);cameraRig.worldToLocal(out);}
function clampHand(v){return THREE.MathUtils.clamp(v,-1,1);}
// Finger curl from joint geometry, independent of hand size and orientation.
const curlA=new THREE.Vector3(),curlB=new THREE.Vector3(),curlC=new THREE.Vector3(),curlD=new THREE.Vector3();
const curlFingers=['index-finger','middle-finger','ring-finger','pinky-finger'];
function countCurledFingers(frame,space,hand,threshold){
 let count=0;
 for(const f of curlFingers){
  if(!sampleJoint(frame,space,hand,f+'-phalanx-proximal',curlA)||!sampleJoint(frame,space,hand,f+'-phalanx-intermediate',curlB)||!sampleJoint(frame,space,hand,f+'-phalanx-distal',curlC)||!sampleJoint(frame,space,hand,f+'-tip',curlD))continue;
  const length=curlA.distanceTo(curlB)+curlB.distanceTo(curlC)+curlC.distanceTo(curlD);
  if(length>.015&&curlA.distanceTo(curlD)/length<threshold)count++;
 }
 return count;
}
function handStickControls(frame,controls){
 const session=renderer.xr.getSession(),space=renderer.xr.getReferenceSpace();
 let left=null,right=null;
 if(session)for(const src of session.inputSources){if(!src.hand)continue;if(src.handedness==='left')left=src;else if(src.handedness==='right')right=src;}
 handTrackingAvailable=!!(left||right);inputMode=handTrackingAvailable?'hands':'controllers';
 if(left){controls.steerX=0;controls.steerY=0;}
 if(right)controls.throttle=0;
 if(!frame||!space||!frame.getJointPose||!handsEnabled||diagMode>=4){for(const g of grabs){g.grabbed=false;g.armed=false;g.indicator.visible=false;}releaseSeat();handGrabbed=false;return;}
 if(handTrackingAvailable)plane.updateMatrixWorld(true);
 if(updateSeatGrip(frame,space,left,right)){handGrabbed=false;return;}
 for(const g of grabs){
  g.indicator.visible=false;
  const src=g.side==='left'?left:right;
  if(!src){g.grabbed=false;g.armed=false;g.selected=null;continue;}
  const hand=src.hand;
  if(!sampleJoint(frame,space,hand,'wrist',gripWrist)||!sampleJoint(frame,space,hand,'middle-finger-phalanx-proximal',gripFinger)||!sampleJoint(frame,space,hand,'thumb-tip',gripThumb)||!sampleJoint(frame,space,hand,'index-finger-tip',gripIndex)){g.grabbed=false;g.armed=false;g.selected=null;continue;}
  grabPoint.copy(gripWrist).lerp(gripFinger,.75);
  let target=g.grabbed?g.selected:null,best=Infinity;
  if(!target)for(const name of g.names){
   const a=instruments.get(name);if(!a?.handle)continue;
   anchorFor(a,candidateAnchor);const d=grabPoint.distanceTo(candidateAnchor);
   if(d<best){best=d;target=a;}
  }
  if(!target){g.grabbed=false;continue;}
  anchorFor(target,grabAnchor);
  const pinch=gripThumb.distanceTo(gripIndex);
  const near=grabPoint.distanceTo(grabAnchor)<.13||gripIndex.distanceTo(grabAnchor)<.10;
  g.indicator.visible=true;g.indicator.position.copy(grabAnchor);
  const curled=g===stickGrab?countCurledFingers(frame,space,hand,g.grabbed?.86:.72):0;
  const wholeGrip=curled>=3;
  const closed=pinch<.028||wholeGrip;
  const opened=pinch>.045&&!wholeGrip;
  if(opened){g.grabbed=false;g.armed=true;g.selected=null;}
  if(!g.grabbed&&g.armed&&near&&closed){
   g.grabbed=true;g.armed=false;g.selected=target;g.start.copy(grabPoint);g.startPower=power;
   if(g===throttleGrab){
    // Match the authored +Z translation in the throttle's parent coordinates.
    axisOrigin.set(0,0,0);axisEnd.set(0,0,1);
    target.node.parent.localToWorld(axisOrigin);target.node.parent.localToWorld(axisEnd);
    cameraRig.worldToLocal(axisOrigin);cameraRig.worldToLocal(axisEnd);
    g.axis.subVectors(axisEnd,axisOrigin).normalize();
   }
  }
  if(g.grabbed){
   if(g===stickGrab){
    throttleAxis.subVectors(grabPoint,g.start).applyQuaternion(cameraRig.quaternion);
    controls.steerX=clampHand(throttleAxis.x/.105);
    controls.steerY=clampHand(throttleAxis.z/.105);
   }else{
    throttleAxis.subVectors(grabPoint,g.start);
    controls.powerTarget=THREE.MathUtils.clamp(g.startPower+throttleAxis.dot(g.axis)/.09,0,1);
   }
  }
  g.mat.color.setHex(g.grabbed?0x34e67b:near?0xffd24d:0x62b7ff);
 }
 handGrabbed=stickGrab.grabbed||throttleGrab.grabbed;
}

const instrumentSpin=new THREE.Quaternion(),instrumentAxis=new THREE.Vector3(0,0,1);
let indicatedRPM=2000+(5500-2000)*.34,indicatedVSI=0;
function bindInstruments(root){
 for(const name of instrumentNames){
  const node=root.getObjectByName(name);
  if(node)instruments.set(name,{node,q:node.quaternion.clone(),p:node.position.clone()});
  else console.warn('Instrument not found: '+name);
 }
 root.updateMatrixWorld(true);
 for(const name of ['Stick','Throttle','Cylinder011']){
  const a=instruments.get(name);if(!a)continue;
  grabBox.setFromObject(a.node);if(grabBox.isEmpty())continue;grabBox.getSize(grabSize);
  grabBox.getCenter(grabLocal);if(name==='Stick')grabLocal.y=grabBox.max.y-grabSize.y*.12;
  a.handle=a.node.worldToLocal(grabLocal.clone());
 }
}
function rotateInstrument(name,degrees){
 const a=instruments.get(name);if(!a)return;
 instrumentSpin.setFromAxisAngle(instrumentAxis,THREE.MathUtils.degToRad(degrees));
 a.node.quaternion.copy(a.q).multiply(instrumentSpin);
}
const stickPitch=new THREE.Quaternion(),stickRoll=new THREE.Quaternion();
const stickX=new THREE.Vector3(1,0,0),stickZ=new THREE.Vector3(0,0,1);
function updateInstruments(dt,controls){
 // Engine currently models shaft power, not crankshaft dynamics. Approximate RPM.
 indicatedRPM=THREE.MathUtils.damp(indicatedRPM,2000+3500*power,4,dt);
 indicatedVSI=THREE.MathUtils.damp(indicatedVSI,velocity.y*196.850394,2,dt);
 const feet=plane.position.y*3.280839895;
 // Local Z of these four needles points towards the pilot, opposite SpeedNeedle.
 rotateInstrument('Cylinder006',-(THREE.MathUtils.clamp(indicatedRPM,0,6000)*.045-.109));
 rotateInstrument('AltitudeNeedle',-(178.910+feet*.36));
 rotateInstrument('I_alt_arrow_10K',-(178.815+feet*.036));
 rotateInstrument('I_vert_speed',-(THREE.MathUtils.clamp(indicatedVSI,-2000,2000)*.09-1.473));
 // Both original node translations share the authored aircraft +Z forward direction.
 // The throttle is a push/pull control; idle positions and rotations are preserved.
 for(const name of ['Throttle','Cylinder011']){
  const a=instruments.get(name);if(a){a.node.position.copy(a.p);a.node.position.z+=.065*power;}
 }
 const stick=instruments.get('Stick');
 if(stick){
  // Rotate in aircraft-authored parent axes, preserving the exported neutral pose.
  stickPitch.setFromAxisAngle(stickX,THREE.MathUtils.degToRad(-controls.steerY*15));
  stickRoll.setFromAxisAngle(stickZ,THREE.MathUtils.degToRad(controls.steerX*15));
  stick.node.quaternion.copy(stickRoll).multiply(stickPitch).multiply(stick.q);
 }
}
const modelLoader=new GLTFLoader();
// Remove material references to missing image sources before GLTFLoader resolves them.
// Keep valid WebP and packed ORM textures untouched.
modelLoader.register(parser=>({
 name:'RepairMissingTextureSources',
 beforeRoot(){
  const json=parser.json, textures=json.textures||[], images=json.images||[];
  const bad=new Set();
  for(let i=0;i<textures.length;i++){
   const t=textures[i],sources=[t.source,t.extensions?.EXT_texture_webp?.source,t.extensions?.KHR_texture_basisu?.source,t.extensions?.EXT_texture_avif?.source];
   if(!sources.some(n=>Number.isInteger(n)&&images[n]&&(images[n].uri!==undefined||images[n].bufferView!==undefined)))bad.add(i);
  }
  if(!bad.size)return;
  function clean(obj){
   if(!obj||typeof obj!=='object')return;
   for(const key of Object.keys(obj)){
    const v=obj[key];
    if(/Texture$/.test(key)&&v&&bad.has(v.index)){console.warn('Skipping missing glTF texture',key,v.index);delete obj[key];}
    else if(v&&typeof v==='object')clean(v);
   }
  }
  for(const mat of json.materials||[])clean(mat);
 }
}));
const modelErrors=[];
let cockpitLoaded=false,exteriorLoaded=false;
plane.add(importedCockpit);
const modelReport=document.createElement('div');
modelReport.style.cssText='position:fixed;left:12px;bottom:60px;max-width:90vw;z-index:100;color:white;background:#18232c;padding:8px;font:13px monospace;white-space:pre-wrap;pointer-events:none';
document.body.appendChild(modelReport);
function reportModels(){
 modelStatus='Cockpit_03 '+(cockpitLoaded?'OK':'pending/error')+' · Exterior_02 '+(exteriorLoaded?'OK':'pending/error')+' · AF '+cockpitFilter+'x';
 modelReport.textContent=modelStatus+(modelErrors.length?'\n'+modelErrors.join('\n'):'');
 modelReport.style.display=modelErrors.length?'block':'none';
}
async function loadAircraft(){
 // Blender can optionally export Draco geometry together with WebP.
 try{
  const {DRACOLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/loaders/DRACOLoader.js');
  const draco=new DRACOLoader();draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/libs/draco/gltf/');modelLoader.setDRACOLoader(draco);
 }catch(e){console.warn('Draco setup',e);}
 try{
  const {MeshoptDecoder}=await import('https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/libs/meshopt_decoder.module.js');
  modelLoader.setMeshoptDecoder(MeshoptDecoder);
 }catch(e){console.warn('Meshopt setup',e);}
 await Promise.allSettled([
  modelLoader.loadAsync('./assets/models/Cockpit_03.glb').then(gltf=>{
   sharpenCockpit(gltf.scene);
   bindInstruments(gltf.scene);
   speedNeedle=gltf.scene.getObjectByName('SpeedNeedle')||null;
   if(speedNeedle)needleZero.copy(speedNeedle.quaternion);else console.warn('SpeedNeedle not found');
   for(const name of ['Cockpit','Chair01','Chair02']){
    const original=gltf.scene.getObjectByName(name);if(!original)continue;
    const mirror=new THREE.Group();mirror.scale.x=-1;mirror.add(original.clone(true));gltf.scene.add(mirror);
   }
   markShadowMeshes(gltf.scene);importedCockpit.add(gltf.scene);cockpit.visible=false;cockpitLoaded=true;
  }).catch(e=>{console.error('Cockpit_03',e);modelErrors.push('Cockpit_03: '+(e?.message||e?.type||String(e)));}),
  modelLoader.loadAsync('./assets/models/Exterior_02.glb').then(gltf=>{
   markShadowMeshes(gltf.scene);importedCockpit.add(gltf.scene);exteriorLoaded=true;
  }).catch(e=>{console.error('Exterior_02',e);modelErrors.push('Exterior_02: '+(e?.message||e?.type||String(e)));})
 ]);
 reportModels();modelsSettled=true;
}
loadAircraft().catch(e=>{modelErrors.push(String(e));reportModels();modelsSettled=true;});


const keys = new Set();
addEventListener('keydown', e => {
  keys.add(e.code);
  if (e.code === 'KeyR') reset();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
document.getElementById('reset').addEventListener('click', reset);

// SI units, body axes: +X right, +Y up, -Z forward.
let speed=38, power=0.34, lastStatus='', alpha=0, beta=0;
const mass=550, gravity=9.81;
// P92 Flight Manual (2008), sections 1.3, 1.4, 4.4, 5.1.2.6.
const p92={wingArea:13.02, span:9.3, chord:1.4, tailArea:1.97, maxPower:73500, propDiameter:1.73, maxMass:600};
let rudder=0, loadFactor=1;
const velocity=new THREE.Vector3(), omega=new THREE.Vector3();
const inertia=classicFlight?new THREE.Vector3(2000,2200,1450):new THREE.Vector3(2800,2200,2250);
const force=new THREE.Vector3(), torque=new THREE.Vector3();
const flow=new THREE.Vector3(), surfaceVelocity=new THREE.Vector3();
const surfaceForce=new THREE.Vector3(), moment=new THREE.Vector3();
const worldForce=new THREE.Vector3(), inverseAttitude=new THREE.Quaternion();
const deltaQ=new THREE.Quaternion(), spinAxis=new THREE.Vector3();
const angularMomentum=new THREE.Vector3(), gyro=new THREE.Vector3();
const surfaces=[
  {r:new THREE.Vector3(-2.325,0,0.12),area:p92.wingArea/2,kind:'left'},
  {r:new THREE.Vector3( 2.325,0,0.12),area:p92.wingArea/2,kind:'right'},
  {r:new THREE.Vector3(0,0.15,3.0),area:p92.tailArea,kind:'tail'},
  {r:new THREE.Vector3(0,0.65,3.0),area:1.25,kind:'fin'}
];
const previousPosition=new THREE.Vector3(), currentPosition=new THREE.Vector3();
const previousAttitude=new THREE.Quaternion(), currentAttitude=new THREE.Quaternion();
let accumulator=0, frameMs=0, physicsMs=0, peakFrameMs=0;
let frameCount=0, frameElapsed=0, fps=0, peakWindow=0;
function reset(){
  plane.position.set(0,geoEnabled?geoHeight(0,180)+450:150,180);
  const startYaw=geoEnabled?0.85:0;
  plane.rotation.set(0.046,startYaw,0,'YXZ');
  velocity.set(-38*Math.sin(startYaw),0,-38*Math.cos(startYaw));omega.set(0,0,0);
  releaseStick();speed=38;power=0.34;indicatedRPM=2000+3500*power;indicatedVSI=0;alpha=0.046;beta=0;rudder=0;loadFactor=1;lastStatus='';
  previousPosition.copy(plane.position);currentPosition.copy(plane.position);
  previousAttitude.copy(plane.quaternion);currentAttitude.copy(plane.quaternion);
  accumulator=0;
}
reset();

// The player starts with head at eye-level in the cockpit.
// In VR the headset's pose remains controlled by WebXR.
const cameraRig = new THREE.Group();
plane.add(cameraRig);
cameraRig.position.copy(seatDefault);
cameraRig.add(camera);
for(const g of grabs)cameraRig.add(g.indicator);
camera.position.set(0, 0, 0);
camera.rotation.set(0, 0, 0);
// Lightweight procedural gloves, no external textures or per-frame allocations.
// All poses are in the same XR reference space as the aircraft-mounted camera.
const handsEnabled=new URLSearchParams(location.search).get('hands')!=='off';
const handMat=new THREE.MeshLambertMaterial({color:0x393c42});
const palmGeo=new THREE.SphereGeometry(1,12,8);
const jointGeo=new THREE.SphereGeometry(1,8,6);
const segmentGeo=new THREE.CylinderGeometry(1,1,1,8,1);
const handUp=new THREE.Vector3(0,1,0);
const handDelta=new THREE.Vector3();
const handStates=[];
const fingerNames=['thumb','index-finger','middle-finger','ring-finger','pinky-finger'];
const jointNames=['wrist',...fingerNames.flatMap((f,i)=>i===0?[f+'-metacarpal',f+'-phalanx-proximal',f+'-phalanx-distal',f+'-tip']:[f+'-metacarpal',f+'-phalanx-proximal',f+'-phalanx-intermediate',f+'-phalanx-distal',f+'-tip'])];
function makeHandMesh(geo,parent){const m=new THREE.Mesh(geo,handMat);m.frustumCulled=false;parent.add(m);return m;}
function makeControllerGlove(side){
 const g=new THREE.Group(),s=side==='left'?-1:1;
 const palm=makeHandMesh(palmGeo,g);palm.scale.set(.038,.048,.023);palm.position.set(0,-.012,.015);
 for(let i=0;i<4;i++){
  const x=s*(i-1.5)*.018;
  const f=makeHandMesh(palmGeo,g);f.scale.set(.009,.027,.012);f.position.set(x,-.018,-.022);f.rotation.x=.65;
 }
 const thumb=makeHandMesh(palmGeo,g);thumb.scale.set(.012,.025,.012);thumb.position.set(s*.036,.012,-.005);thumb.rotation.z=-s*.55;
 return g;
}
for(const side of ['left','right']){
 const root=new THREE.Group();root.visible=false;cameraRig.add(root);
 const glove=makeControllerGlove(side);root.add(glove);
 const tracked=new THREE.Group();root.add(tracked);
 const joints=new Map(jointNames.map(name=>[name,makeHandMesh(jointGeo,tracked)]));
 const links=[];
 for(const f of fingerNames){
  const names=jointNames.filter(n=>n.startsWith(f+'-'));
  let prev='wrist';for(const name of names){links.push({a:prev,b:name,mesh:makeHandMesh(segmentGeo,tracked)});prev=name;}
 }
 const palm=makeHandMesh(palmGeo,tracked);
 const positions=new Map(jointNames.map(name=>[name,new THREE.Vector3()]));
 const valid=new Set();
 handStates.push({side,root,glove,tracked,joints,links,palm,positions,valid});
}
// Preload the standard WebXR skinned hands, preferably from the repository.
let handModelsSettled=false;
const handAssetCDN='https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/generic-hand/';
// Keep bone palettes in mesh-local space, before converting to Float32 for GPU.
// Standard attached skinning cancels meshWorld on GPU after blending world-space
// bone matrices. At large flight coordinates that subtraction loses precision.
const useLocalHandSkin=new URLSearchParams(location.search).get('handskin')!=='world';
function installLocalHandSkin(model){
 if(!useLocalHandSkin)return;
 const groups=new Map();
 model.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||!mesh.skeleton)return;
  const list=groups.get(mesh.skeleton)||[];list.push(mesh);groups.set(mesh.skeleton,list);
 });
 for(const [skeleton,meshes] of groups){
  // A mesh-local palette can be shared only by meshes with the same world transform.
  // Generic-hand is a single skinned mesh; retain standard behavior otherwise.
  if(meshes.length!==1||meshes[0].bindMode!==THREE.AttachedBindMode)continue;
  const mesh=meshes[0];
  const inverseMesh=new THREE.Matrix4(),localBone=new THREE.Matrix4();
  const identity=new THREE.Matrix4();
  const originalUpdateWorld=mesh.updateMatrixWorld;
  mesh.updateMatrixWorld=function(force){
   originalUpdateWorld.call(this,force);
   this.bindMatrixInverse.identity();
  };
  mesh.bindMatrixInverse.identity();
  skeleton.update=function(){
   // JS Matrix4 arithmetic is double precision. Cancel the aircraft translation
   // on CPU, so the Float32 bone texture contains only small local values.
   inverseMesh.copy(mesh.matrixWorld).invert();
   for(let i=0;i<this.bones.length;i++){
    localBone.multiplyMatrices(inverseMesh,this.bones[i]?.matrixWorld||identity);
    localBone.multiply(this.boneInverses[i]);
    localBone.toArray(this.boneMatrices,i*16);
   }
   if(this.boneTexture)this.boneTexture.needsUpdate=true;
  };
  // Preserve Three's CPU skinning API for raycasting / bounds, if used later.
  const originalApply=mesh.applyBoneTransform;
  const cpuInverse=new THREE.Matrix4();
  mesh.applyBoneTransform=function(index,target){
   cpuInverse.copy(this.matrixWorld).invert();
   this.bindMatrixInverse.copy(cpuInverse);
   try{return originalApply.call(this,index,target);}
   finally{this.bindMatrixInverse.identity();}
  };
 }
}
async function loadHandModels(){
 if(!handsEnabled||new URLSearchParams(location.search).get('hands')==='procedural'){handModelsSettled=true;return;}
 const loader=new GLTFLoader();
 await Promise.allSettled(handStates.map(async h=>{
  let gltf;
  try{gltf=await loader.loadAsync('./assets/hands/'+h.side+'.glb');}
  catch{gltf=await loader.loadAsync(handAssetCDN+h.side+'.glb');}
  const model=gltf.scene.children[0];
  if(!model||!model.getObjectByProperty('type','SkinnedMesh'))throw Error('Invalid hand mesh');
  h.bones=new Map(jointNames.map(n=>[n,model.getObjectByName(n)]).filter(([n,b])=>b));
  if(h.bones.size!==25)throw Error('Incomplete hand skeleton');
  model.traverse(o=>{if(o.isMesh){o.frustumCulled=false;o.castShadow=false;o.receiveShadow=false;o.material=handMat;}});
  installLocalHandSkin(model);
  h.skin=model;h.root.add(model);model.visible=false;
 }));
 handModelsSettled=true;
}
loadHandModels().catch(e=>{console.warn('Hand models',e);handModelsSettled=true;});
const handRawPose=new URLSearchParams(location.search).get('handfilter')==='off';
const handTargetPosition=new THREE.Vector3(),handTargetQuaternion=new THREE.Quaternion();
function updateVirtualHands(frame,dt){
 const session=renderer.xr.getSession(),space=renderer.xr.getReferenceSpace();
 for(const h of handStates){
  h.root.visible=false;if(h.skin)h.skin.visible=false;
  if(!handsEnabled||!frame||!session||!space||diagMode>=4){h.poseFiltered=false;continue;}
  let src=null;
  for(const input of session.inputSources)if(input.handedness===h.side&&(input.hand||input.gripSpace)){src=input;if(input.hand)break;}
  if(!src){h.poseFiltered=false;continue;}
  if(src.hand&&frame.getJointPose){
   h.root.position.set(0,0,0);h.root.quaternion.identity();h.glove.visible=false;h.tracked.visible=!h.skin;h.valid.clear();
   if(h.skin){
    let complete=true;
    const seeded=h.poseFiltered&&h.poseSource===src&&!handRawPose;
    for(const [name,bone] of h.bones){
     const joint=src.hand.get(name),pose=joint?frame.getJointPose(joint,space):null;
     if(!pose){complete=false;break;}
     const p=pose.transform.position,q=pose.transform.orientation;
     handTargetPosition.set(p.x,p.y,p.z);handTargetQuaternion.set(q.x,q.y,q.z,q.w).normalize();
     // Match filter weights for every bone to avoid relative shearing during motion.
     const weight=seeded?1-Math.exp(-Math.max(0,dt)/.040):1;
     bone.position.lerp(handTargetPosition,weight);bone.quaternion.slerp(handTargetQuaternion,weight);
    }
    h.poseFiltered=complete;h.poseSource=src;
    h.skin.visible=complete;h.root.visible=complete;if(complete)continue;
    h.tracked.visible=true;
   }
   for(const [name,m] of h.joints){
    const joint=src.hand.get(name),pose=joint?frame.getJointPose(joint,space):null;
    m.visible=!!pose;if(!pose)continue;
    const p=pose.transform.position;h.positions.get(name).set(p.x,p.y,p.z);m.position.copy(h.positions.get(name));
    m.scale.setScalar(Math.max(.006,pose.radius||.008));h.valid.add(name);
   }
   for(const link of h.links){
    const m=link.mesh;m.visible=h.valid.has(link.a)&&h.valid.has(link.b);if(!m.visible)continue;
    const a=h.positions.get(link.a),b=h.positions.get(link.b);handDelta.subVectors(b,a);
    const len=handDelta.length();if(len<.0001){m.visible=false;continue;}
    m.position.copy(a).addScaledVector(handDelta,.5);m.quaternion.setFromUnitVectors(handUp,handDelta.multiplyScalar(1/len));m.scale.set(.008,len,.008);
   }
   h.palm.visible=h.valid.has('wrist')&&h.valid.has('middle-finger-metacarpal')&&h.valid.has('middle-finger-phalanx-proximal');
   if(h.palm.visible){
    const a=h.positions.get('wrist'),b=h.positions.get('middle-finger-phalanx-proximal');
    handDelta.subVectors(b,a);const len=handDelta.length();
    h.palm.position.copy(a).addScaledVector(handDelta,.5);
    if(len>.0001)h.palm.quaternion.setFromUnitVectors(handUp,handDelta.multiplyScalar(1/len));
    h.palm.scale.set(.032,Math.max(.025,len*.56),.014);
   }
   h.root.visible=h.valid.has('wrist');
  }else if(src.gripSpace){
   h.poseFiltered=false;
   const pose=frame.getPose(src.gripSpace,space);if(!pose)continue;
   const p=pose.transform.position,q=pose.transform.orientation;
   h.root.position.set(p.x,p.y,p.z);h.root.quaternion.set(q.x,q.y,q.z,q.w);
   h.glove.visible=true;h.tracked.visible=false;h.root.visible=true;
  }
 }
}

 // Aircraft-fixed diagnostic display, independent of headset orientation.
// Immutable glyph atlas: no canvas drawing or texture uploads during flight.
const glyphs=' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ.-+%/?';
const atlas=document.createElement('canvas');atlas.width=512;atlas.height=128;
const ac=atlas.getContext('2d');ac.fillStyle='#101c23';ac.fillRect(0,0,512,128);ac.fillStyle='#e2f8ed';ac.font='bold 23px monospace';ac.textAlign='center';ac.textBaseline='middle';
for(let i=0;i<glyphs.length;i++)ac.fillText(glyphs[i],(i%16)*32+16,Math.floor(i/16)*32+16);
const statsTexture=new THREE.CanvasTexture(atlas);statsTexture.colorSpace=THREE.SRGBColorSpace;statsTexture.generateMipmaps=false;statsTexture.minFilter=THREE.LinearFilter;
renderer.initTexture(statsTexture);
const statsPanel=new THREE.Group();statsPanel.position.set(.39,.75,-.09);statsPanel.rotation.y=-.48;statsPanel.rotation.x=-.10;plane.add(statsPanel);
const glyphCols=22,glyphRows=4,glyphCount=glyphCols*glyphRows;
const glyphPos=new Float32Array(glyphCount*12),glyphUV=new Float32Array(glyphCount*8),glyphIndex=new Uint16Array(glyphCount*6);
for(let i=0;i<glyphCount;i++){const x=-.14+i%glyphCols*.28/glyphCols,y=.07-Math.floor(i/glyphCols)*.035,w=.28/glyphCols,h=.035;glyphPos.set([x,y-h,0,x+w,y-h,0,x+w,y,0,x,y,0],i*12);const k=i*4;glyphIndex.set([k,k+1,k+2,k,k+2,k+3],i*6);}
const glyphGeo=new THREE.BufferGeometry();glyphGeo.setAttribute('position',new THREE.BufferAttribute(glyphPos,3));glyphGeo.setAttribute('uv',new THREE.BufferAttribute(glyphUV,2).setUsage(THREE.DynamicDrawUsage));glyphGeo.setIndex(new THREE.BufferAttribute(glyphIndex,1));
const glyphMesh=new THREE.Mesh(glyphGeo,new THREE.MeshBasicMaterial({map:statsTexture,side:THREE.DoubleSide,toneMapped:false,depthTest:false,depthWrite:false}));glyphMesh.renderOrder=1000;glyphMesh.frustumCulled=false;statsPanel.add(glyphMesh);
const graphGroup=new THREE.Group();graphGroup.visible=false;statsPanel.add(graphGroup);
const graphBack=new THREE.Mesh(new THREE.PlaneGeometry(.28,.14),new THREE.MeshBasicMaterial({color:0x101c23,depthTest:false,depthWrite:false}));graphBack.renderOrder=1000;graphGroup.add(graphBack);
const graphCapacity=800,graphLines=[];
for(const color of [0xf3dc82,0x78d6ff,0xf29470,0xff5577]){
 const g=new THREE.BufferGeometry(),attr=new THREE.BufferAttribute(new Float32Array(graphCapacity*6),3).setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',attr);g.setDrawRange(0,0);const l=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color,depthTest:false,depthWrite:false,toneMapped:false}));l.frustumCulled=false;l.renderOrder=1001;graphGroup.add(l);graphLines.push(l);
}
const uploadLampMat=new THREE.MeshBasicMaterial({color:0x36df69,depthTest:false,depthWrite:false,toneMapped:false});
const uploadLamp=new THREE.Mesh(new THREE.CircleGeometry(.008,12),uploadLampMat);uploadLamp.position.set(.20,.79,-.13);uploadLamp.rotation.y=-.25;uploadLamp.renderOrder=1002;plane.add(uploadLamp);
let lastPanelKey='';
function drawStats(){
 glyphMesh.visible=!traceHud;graphGroup.visible=traceHud;
 if(traceHud){
  const end=traceCount,newest=end?trace[((end-1)%traceN)*traceStride]:0,begin=newest-6000,period=1000/(xrHz||72);
  let first=end;while(first>Math.max(0,end-traceN)&&trace[((first-1)%traceN)*traceStride]>=begin)first--;
  first=Math.max(first,end-graphCapacity);
  for(let k=0;k<4;k++){const g=graphLines[k].geometry,attr=g.attributes.position;let n=0,px=0,py=0;for(let j=first;j<end;j++){const i=(j%traceN)*traceStride,x=-.135+.27*(trace[i]-begin)/6000;const v=k===0?trace[i+1]:k===1?trace[i+2]:trace[i+3]+trace[i+4]+trace[i+5]+trace[i+6],y=-.065+.13*Math.min(1,v/(3*period));if(k===3){if(trace[i+9]&2){attr.array.set([x,-.065,.001,x,.065,.001],n*3);n+=2;}}else if(j>first){attr.array.set([px,py,.001,x,y,.001],n*3);n+=2;}px=x;py=y;}g.setDrawRange(0,n);attr.needsUpdate=true;}
  lastPanelKey='';return true;
 }
 const lines=[(!initialWorldReady?'LOADING WORLD':!flightStarted&&!renderer.xr.isPresenting?'WAIT VR':diagMode===5?'AUTO TURN':'SPD '+Math.round(speed*3.6)+' LOD '+cockpitLod.value.toFixed(1)),'FPS '+Math.round(fps)+' DC '+drawCalls,'TRI '+Math.round(drawTriangles/1000)+'K '+(xrHz||'?')+'HZ '+(cabinShadows?'SH':'--'),(diagMode===0?(inputMode==='hands'?(seatSide?'SEAT GRAB':stickGrab.grabbed&&throttleGrab.grabbed?'STICK GAS':stickGrab.grabbed?'STICK GRAB':throttleGrab.grabbed?'GAS GRAB':'HAND READY'):'CONTROLLERS'):diagModes[diagMode])+' '+(stressMode===1?'U64':stressMode===2?'U256':(timingMode?'SYNC':'RAW'))];
 const key=lines.map(l=>l.padEnd(glyphCols).slice(0,glyphCols)).join('');
 if(key===lastPanelKey)return false;lastPanelKey=key;
 for(let i=0;i<glyphCount;i++){const n=Math.max(0,glyphs.indexOf(key[i])),u=(n%16)/16,v=1-Math.floor(n/16)/4;glyphUV.set([u,v-.25,u+1/16,v-.25,u+1/16,v,u,v],i*8);}
 glyphGeo.attributes.uv.needsUpdate=true;return true;
}

function axisValue(gamepad, preferred, fallback) {
  const a = gamepad.axes;
  const i = a.length > preferred ? preferred : fallback;
  const raw = a[i] ?? 0;
  return Math.abs(raw) < 0.16 ? 0 : Math.sign(raw) * (Math.abs(raw) - 0.16) / 0.84;
}
let resetWasDown = false;
const diagModes=['NORMAL','NO TEXTURES','NO FAR','WIREFRAME','MINIMAL','AUTO TURN'];
const testOrigin=new THREE.Vector3(),testAttitude=new THREE.Quaternion(),testYaw=new THREE.Quaternion(),testUp=new THREE.Vector3(0,1,0);
let testStart=null,testAngle=0,testPreviousTime=null;
let diagMode=0,modeWasDown=false,hzWasDown=false,refreshBusy=false,refreshNote='';
let xrHz=0, drawCalls=0, drawTriangles=0;
let drawAverage=0,drawPeak=0,drawSamples=0,drawSum=0;
function captureRenderStats(){
 drawCalls=renderer.info.render.calls;drawTriangles=renderer.info.render.triangles;
 drawSamples++;drawSum+=drawCalls;drawAverage=drawSum/drawSamples;drawPeak=Math.max(drawPeak,drawCalls);
}
function resetRenderStats(){drawAverage=drawPeak=drawSamples=drawSum=0;}
let timingMode=0,timingWasDown=false,clockError=0;
let panelEnabled=true,panelWasDown=false;
const timingNames=['RAW','SYNC'];
const testHorizon=new THREE.GridHelper(6000,120,0xffffff,0x819eb0);
// Broad opaque markers distinguish edge aliasing from repeated-frame judder.
const testMarkers=new THREE.Group();
const markerMat=new THREE.MeshBasicMaterial({color:0x314b60});
for(let i=0;i<16;i++){const a=i*Math.PI/8,m=new THREE.Mesh(new THREE.BoxGeometry(8,60,8),markerMat);m.position.set(Math.cos(a)*180,120,Math.sin(a)*180);testMarkers.add(m);}
testHorizon.add(testMarkers);
testHorizon.visible=false;scene.add(testHorizon);
const diagFlat=new THREE.MeshBasicMaterial({color:0x839775});
const diagWire=new THREE.MeshBasicMaterial({color:0x526e60,wireframe:true});
function syncRefresh(){
  const hz=renderer.xr.getSession()?.frameRate;
  xrHz=Number.isFinite(hz)?hz:0;
  physicsDt=1/(xrHz>=60&&xrHz<=144?xrHz*2:180);
  lastTime=null;clockError=0;testStart=null;testPreviousTime=null;accumulator=0;previousPosition.copy(currentPosition);previousAttitude.copy(currentAttitude);
}
async function toggleRefresh(initial=false){
  const session=renderer.xr.getSession();
  if(!session||refreshBusy)return;
  const requested=initial?72:Math.abs((session.frameRate||xrHz||72)-72)<0.1?90:72;
  if(Math.abs((session.frameRate||0)-requested)<0.1){refreshNote=requested+' HZ';return;}
  const target=Array.from(session.supportedFrameRates||[]).find(h=>Math.abs(h-requested)<0.1);
  if(typeof session.updateTargetFrameRate!=='function'||target===undefined){refreshNote=requested+' HZ UNSUPPORTED';return;}
  refreshBusy=true;
  try{await session.updateTargetFrameRate(target);if(renderer.xr.getSession()===session){syncRefresh();refreshNote=requested+' HZ REQUESTED';}}
  catch{refreshNote=requested+' HZ REQUEST FAILED';}finally{refreshBusy=false;}
}
function drawDiagnosticFrame(){
  if(diagMode===0){testHorizon.visible=false;renderer.render(scene,camera);captureRenderStats();return;}
  const saved=[];
  function apply(mesh,far){
    if(diagMode>=4||(diagMode===2&&far)){saved.push([mesh,mesh.visible,mesh.material]);mesh.visible=false;}
    else if(diagMode===1||diagMode===3){saved.push([mesh,mesh.visible,mesh.material]);mesh.material=diagMode===1?diagFlat:diagWire;}
  }
  if(diagMode!==0){
    for(const t of geoTiles.values())apply(t.mesh,false);
    for(const t of farTiles.values())apply(t.mesh,true);
    for(const m of chunks.values())apply(m,false);
    if(diagMode>=4){saved.push([runway,runway.visible,runway.material]);runway.visible=false;
      for(const m of [cockpit,importedCockpit]){saved.push([m,m.visible,undefined]);m.visible=false;}
    }
  }
  testHorizon.visible=diagMode>=4;
  try{renderer.render(scene,camera);captureRenderStats();}
  finally{for(const [m,v,mat] of saved){m.visible=v;if(mat!==undefined)m.material=mat;}}
}
function getControls(frame) {
  let steerX = 0, steerY = 0, throttle = 0, rudderInput=0, controllers = 0, resetDown = false, modeDown=false,hzDown=false,timingDown=false,panelDown=false,markDown=false,graphDown=false,stressDown=false,shadowDown=false;
  const session = renderer.xr.getSession();
  if (session) {
    for (const src of session.inputSources) {
      if (!src.gamepad||src.hand) continue;
      const hand = src.handedness;
      const x = axisValue(src.gamepad, 2, 0);
      const y = axisValue(src.gamepad, 3, 1);
      if (hand === 'right') { steerX = x; steerY = y; controllers++; }
      if (hand === 'left') { throttle = -y; rudderInput=x; controllers++; }
      if(src.gamepad.buttons[4]?.pressed)resetDown=true;
      if(src.handedness==='right'&&src.gamepad.buttons[0]?.pressed)markDown=true;
      if(src.handedness==='left'&&src.gamepad.buttons[0]?.pressed)graphDown=true;
      if(hand==='right'&&src.gamepad.buttons[3]?.pressed)timingDown=true;
      if(hand==='right'&&src.gamepad.buttons[1]?.pressed)stressDown=true;

      if(hand==='left'&&src.gamepad.buttons[1]?.pressed)shadowDown=true;
      if(hand==='left'&&src.gamepad.buttons[3]?.pressed)panelDown=true;
      if(src.gamepad.buttons[5]?.pressed){if(hand==='right')modeDown=true;else if(hand==='left')hzDown=true;}
    }
  }
  if (keys.has('ArrowLeft') || keys.has('KeyA')) steerX = -1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) steerX = 1;
  if (keys.has('ArrowUp') || (keys.has('KeyW') && !keys.has('ShiftLeft'))) steerY = -1;
  if (keys.has('ArrowDown') || (keys.has('KeyS') && !keys.has('ShiftLeft'))) steerY = 1;
  if (keys.has('ShiftLeft') && keys.has('KeyW')) throttle = 1;
  if (keys.has('ShiftLeft') && keys.has('KeyS')) throttle = -1;
  modeDown=modeDown||keys.has('KeyM');hzDown=hzDown||keys.has('KeyH');
  if(modeDown&&!modeWasDown){
    diagMode=(diagMode+1)%diagModes.length;resetRenderStats();
    if(diagMode>=4){testOrigin.copy(currentPosition);testAttitude.copy(currentAttitude);testHorizon.position.copy(testOrigin);testHorizon.position.y-=120;testStart=null;testAngle=0;testPreviousTime=null;}
    accumulator=0;previousPosition.copy(currentPosition);previousAttitude.copy(currentAttitude);
  }
  if(hzDown&&!hzWasDown)toggleRefresh();
  modeWasDown=modeDown;hzWasDown=hzDown;
  timingDown=timingDown||keys.has('KeyT');
  if(timingDown&&!timingWasDown){timingMode=1-timingMode;clockError=0;}
  timingWasDown=timingDown;
  panelDown=panelDown||keys.has('KeyP');
  if(panelDown&&!panelWasDown){panelEnabled=!panelEnabled;statsPanel.visible=panelEnabled;}
  panelWasDown=panelDown;
  shadowDown=shadowDown||keys.has('KeyL');if(shadowDown&&!shadowHeld)setCabinShadows(!cabinShadows);shadowHeld=shadowDown;
  stressDown=stressDown||keys.has('KeyU');if(stressDown&&!stressHeld){stressMode=(stressMode+1)%3;stressRow=0;}stressHeld=stressDown;
  markDown=markDown||keys.has('KeyJ');if(markDown&&!markHeld)traceMarker=true;markHeld=markDown;
  graphDown=graphDown||keys.has('KeyG');if(graphDown&&!graphHeld)traceHud=!traceHud;graphHeld=graphDown;
  if (resetDown && !resetWasDown) reset();
  resetWasDown = resetDown;
  if(keys.has('KeyQ'))rudderInput=-1;
  if(keys.has('KeyE'))rudderInput=1;
  const controls={steerX,steerY,throttle,rudderInput,controllers,powerTarget:null};
  handStickControls(frame,controls);return controls;
}
// Each aerodynamic surface sees its own local airspeed, including rotation.
function physicsStep(dt,controls){
  power=controls.powerTarget!==null?THREE.MathUtils.damp(power,controls.powerTarget,12,dt):THREE.MathUtils.clamp(power+controls.throttle*dt*0.35,0,1);
  filteredRoll=classicFlight?controls.steerX:THREE.MathUtils.damp(filteredRoll,controls.steerX,8,dt);
  filteredPitch=classicFlight?controls.steerY:THREE.MathUtils.damp(filteredPitch,controls.steerY,8,dt);
  inverseAttitude.copy(plane.quaternion).invert();
  flow.copy(velocity).applyQuaternion(inverseAttitude);
  alpha=Math.atan2(-flow.y,-flow.z);
  beta=Math.atan2(flow.x,Math.hypot(flow.y,flow.z));
  // Propeller thrust always follows the aircraft longitudinal axis.
  const rho=1.225*Math.exp(-Math.max(0,plane.position.y+12)/10000);
  const shaftPower=power*p92.maxPower*rho/1.225;
  const diskArea=Math.PI*(p92.propDiameter/2)**2;
  // Approximate propeller momentum theory, finite static thrust, power-limited in flight.
  const axial=Math.max(0,-flow.z), usefulPower=shaftPower*0.72;
  let induced=0;
  if(usefulPower>0){
    let lo=0,hi=Math.cbrt(usefulPower/(2*rho*diskArea));
    for(let i=0;i<12;i++){const m=(lo+hi)/2;if(2*rho*diskArea*m*(axial+m)**2>usefulPower)hi=m;else lo=m;}
    induced=(lo+hi)/2;
  }
  const thrust=2*rho*diskArea*induced*(axial+induced);
  rudder=THREE.MathUtils.damp(rudder,controls.rudderInput,5,dt);
  force.set(0,0,-thrust);torque.set(0,0,0);
  for(const s of surfaces){
    surfaceVelocity.crossVectors(omega,s.r).add(flow);
    const fin=s.kind==='fin', tail=s.kind==='tail';
    const u=-surfaceVelocity.z, v=fin?surfaceVelocity.x:-surfaceVelocity.y;
    const v2=u*u+v*v;
    if(v2<0.01)continue;
    const a=Math.atan2(v,u);
    let incidence=0, slope=5.0, maxCl=1.60;
    if(tail){incidence=-0.080-filteredPitch*(classicFlight?.18:(filteredPitch>=0?.20:.15));slope=3.5;maxCl=1.1;}
    else if(fin){slope=3.0;maxCl=1.1;incidence=-rudder*0.18;}
    else incidence=0.060+(s.kind==='left'?1:-1)*filteredRoll*(classicFlight?.09:.055);
    const effective=a+incidence;
    const separated=THREE.MathUtils.smoothstep(Math.abs(effective),tail||fin?0.25:0.32,0.58);
    const cl=THREE.MathUtils.clamp(slope*effective,-maxCl,maxCl)*(1-0.75*separated);
    const cd=0.012+0.055*cl*cl+0.7*separated;
    const q=0.5*rho*v2*s.area, inv=1/Math.sqrt(v2);
    // Lift perpendicular to the local flow; drag opposite it.
    if(fin)surfaceForce.set((-cl*u-cd*v)*q*inv,0,(cl*v+cd*u)*q*inv);
    else surfaceForce.set(0,(cl*u+cd*v)*q*inv,(-cl*v+cd*u)*q*inv);
    force.add(surfaceForce);
    torque.add(moment.crossVectors(s.r,surfaceForce));
  }
  // Fuselage drag and lateral resistance. No artificial heading lock.
  force.x-=0.5*rho*2.1*flow.x*Math.abs(flow.x);
  force.y-=0.5*rho*0.8*flow.y*Math.abs(flow.y);
  force.z-=0.5*rho*0.24*flow.z*Math.abs(flow.z);
  // Modest additional damping for unresolved airframe geometry.
  const damping=Math.min(2.5,flow.length()/32);
  torque.x-=(classicFlight?250:400)*damping*omega.x;
  torque.y-=1500*damping*omega.y;
  torque.z-=(classicFlight?180:360)*damping*omega.z;
  angularMomentum.copy(omega).multiply(inertia);
  gyro.crossVectors(omega,angularMomentum);
  torque.sub(gyro).divide(inertia);
  omega.addScaledVector(torque,dt);
  const rate=omega.length();
  if(rate>1e-8){
    spinAxis.copy(omega).multiplyScalar(1/rate);
    deltaQ.setFromAxisAngle(spinAxis,rate*dt);
    plane.quaternion.multiply(deltaQ).normalize();
  }
  loadFactor=force.y/(mass*gravity);
  worldForce.copy(force).applyQuaternion(plane.quaternion);
  worldForce.y-=mass*gravity;
  velocity.addScaledVector(worldForce,dt/mass);
  plane.position.addScaledVector(velocity,dt);
  speed=velocity.length();
  // Temporary terrain protection, not a landing/contact model.
  const minimumY=terrainHeight(plane.position.x,plane.position.z)+15;
  if(plane.position.y<minimumY){
    plane.position.y=minimumY;
    if(velocity.y<0)velocity.y=0;
    lastStatus='Защита от земли';
  }else lastStatus='';
}
// Fixed-size frame recorder: no per-frame object allocation or GPU readback.
const traceN=8192,traceStride=19,trace=new Float64Array(traceN*traceStride);
let traceCount=0,traceStart=0,tracePrevWall=0,traceMarker=false,markHeld=false,traceHud=false,traceSteps=0,graphHeld=false;
const traceQ=new THREE.Quaternion();let traceQValid=false;
function traceReset(){traceCount=0;traceStart=0;tracePrevWall=0;traceMarker=false;markHeld=false;traceQValid=false;}
function traceFrame(t,wall,dt,phys,land,hudCost,renderCost,steps,hudUpdated){
 if(!renderer.xr.isPresenting)return;
 if(!traceCount)traceStart=wall;
 const i=(traceCount%traceN)*traceStride;
 trace[i]=wall-traceStart;trace[i+1]=dt;trace[i+2]=tracePrevWall?wall-tracePrevWall:0;
 trace[i+3]=phys;trace[i+4]=land;trace[i+5]=hudCost;trace[i+6]=renderCost;
 trace[i+7]=traceQValid?2*Math.acos(Math.min(1,Math.abs(traceQ.dot(plane.quaternion))))*180/Math.PI:0;
 trace[i+8]=steps;trace[i+9]=(hudUpdated?1:0)|(traceMarker?2:0)|(panelEnabled?4:0);
 trace[i+10]=diagMode;trace[i+11]=xrHz||72;trace[i+12]=photoBytesFrame;trace[i+13]=photoAllocFrame;trace[i+14]=photoMipFrame;trace[i+15]=stressBytesFrame;trace[i+16]=stressMode;trace[i+17]=cabinShadows&&diagMode<4?1:0;trace[i+18]=cockpitLod.value;
 traceQ.copy(plane.quaternion);traceQValid=true;tracePrevWall=wall;traceMarker=false;traceCount++;
}
function plotTrace(ctx,x,y,w,h,seconds){
 const end=traceCount;if(!end)return;
 const newest=trace[((end-1)%traceN)*traceStride],start=newest-seconds*1000;
 let first=end-1;while(first>Math.max(0,end-traceN)&&trace[((first-1)%traceN)*traceStride]>=start)first--;
 const hz=xrHz||72,period=1000/hz,top=period*3;
 ctx.fillStyle='#09131c';ctx.fillRect(x,y,w,h);ctx.strokeStyle='#355361';
 for(let k=1;k<=3;k++){const yy=y+h-h*k*period/top;ctx.beginPath();ctx.moveTo(x,yy);ctx.lineTo(x+w,yy);ctx.stroke();}
 const colors=['#f3dc82','#78d6ff','#f29470'];
 for(let k=0;k<3;k++){ctx.beginPath();ctx.strokeStyle=colors[k];ctx.lineWidth=2;for(let j=first;j<end;j++){const i=(j%traceN)*traceStride,xx=x+w*(trace[i]-start)/(seconds*1000),value=k===0?trace[i+1]:k===1?trace[i+2]:trace[i+3]+trace[i+4]+trace[i+5]+trace[i+6],yy=y+h-h*Math.min(top,value)/top;if(j===first)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy);}ctx.stroke();}
 for(let j=first;j<end;j++){const i=(j%traceN)*traceStride,xx=x+w*(trace[i]-start)/(seconds*1000);if(trace[i+12]||trace[i+13]){ctx.fillStyle='#ff3030';ctx.fillRect(xx,y+h-10,2,5);}if(trace[i+9]&2){ctx.strokeStyle='#ff5577';ctx.beginPath();ctx.moveTo(xx,y);ctx.lineTo(xx,y+h);ctx.stroke();}else if(trace[i+9]&1){ctx.fillStyle='#a0e0a0';ctx.fillRect(xx,y+h-5,2,5);}}
}
function exportTrace(){
 const rows=[];for(let j=Math.max(0,traceCount-traceN);j<traceCount;j++){const i=(j%traceN)*traceStride;rows.push(Array.from(trace.subarray(i,i+traceStride),v=>+v.toFixed(4)));}
 return {version:'0.10.41',world:staticWorld?'static':'dynamic',columns:['elapsed_ms','xr_dt_ms','callback_wall_dt_ms','physics_ms','terrain_ms','hud_ms','render_submit_ms','aircraft_angle_deg','physics_steps','flags_hud1_mark2_panel4','mode','hz','photo_upload_bytes','photo_alloc_bytes','mipmap_generations','stress_upload_bytes','stress_mode','cabin_shadows','cockpit_lod_bias'],rows};
}
function showTraceReport(){
 const el=document.getElementById('traceReport'),cv=document.getElementById('traceGraph');if(!traceCount)return;
 el.hidden=false;plotTrace(cv.getContext('2d'),0,0,cv.width,cv.height,10);
 document.getElementById('traceInfo').textContent='Frames: '+Math.min(traceCount,traceN)+' · last 10 s graph · yellow XR, blue callback, orange CPU, red marker, green HUD geometry, red bottom GPU photo';
}
document.getElementById('traceCopy').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(exportTrace()));document.getElementById('traceInfo').textContent='Copied';}catch(e){document.getElementById('traceInfo').textContent=e.message;}};
document.getElementById('traceDownload').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(exportTrace())],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='quest-frame-trace.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};

let lastTime=null,hudTimer=0;
let physicsDt=1/180; // Two fixed physics substeps per nominal 90 Hz XR frame.
renderer.setAnimationLoop((time,frame)=>{
  photoBytesFrame=photoAllocFrame=photoMipFrame=stressBytesFrame=0;
  const traceWall=performance.now();let traceHudCost=0,traceHudUpdated=false,traceStepCount=0;
  const rawDt=lastTime===null?0:Math.max(0,(time-lastTime)/1000);
  let dt=Math.min(rawDt,0.10);
  // XR callback timestamps already share the presentation clock, but small timing
  // variations can become visible as nonuniform artificial rotation. Quantize to
  // refresh periods, with slow phase correction to avoid accumulated drift.
  if(timingMode===1&&renderer.xr.isPresenting&&rawDt>0){
    const period=1/(xrHz||90);
    const periods=Math.max(1,Math.round(rawDt/period));
    const nominal=Math.min(0.10,periods*period);
    clockError=THREE.MathUtils.clamp(clockError+dt-nominal,-period,period);
    const correction=THREE.MathUtils.clamp(clockError*0.025,-period*0.02,period*0.02);
    dt=nominal+correction;clockError-=correction;
  }
  lastTime=time;
  if(rawDt>0){
    frameMs=frameMs?frameMs*0.9+rawDt*100:rawDt*1000;
    frameCount++;frameElapsed+=rawDt;peakWindow=Math.max(peakWindow,rawDt*1000);
    if(frameElapsed>=0.5){fps=frameCount/frameElapsed;peakFrameMs=peakWindow;frameCount=0;frameElapsed=0;peakWindow=0;}
  }
  // Restore the authoritative physics state before sampling inputs or stepping.
  plane.position.copy(currentPosition);plane.quaternion.copy(currentAttitude);
  if(renderer.xr.isPresenting)flightStarted=true;
  const controls=getControls(frame);
  if(initialWorldReady&&(flightStarted||renderer.xr.isPresenting)&&!geoSpawnPending&&diagMode!==5)accumulator+=dt;
  const startPhysics=performance.now();
  while(accumulator+1e-9>=physicsDt){
    previousPosition.copy(currentPosition);previousAttitude.copy(currentAttitude);
    physicsStep(physicsDt,controls);traceStepCount++;
    currentPosition.copy(plane.position);currentAttitude.copy(plane.quaternion);
    accumulator=Math.max(0,accumulator-physicsDt);
  }
  const tracePhys=performance.now()-startPhysics;physicsMs=physicsMs*0.9+tracePhys*0.1;
  // Render an interpolated pose only; physics never integrates this pose.
  const blend=THREE.MathUtils.clamp(accumulator/physicsDt,0,1);
  plane.position.lerpVectors(previousPosition,currentPosition,blend);
  plane.quaternion.slerpQuaternions(previousAttitude,currentAttitude,blend);
  // Independent visual-only constant turn: no simulation, input or interpolation.
  if(diagMode===5){
    if(testStart===null)testStart=time;
    plane.position.copy(testOrigin);
    const step=testPreviousTime===null?0:timingMode===1?1/(xrHz||90):Math.max(0,(time-testPreviousTime)*0.001);
    testPreviousTime=time;testAngle=(testAngle+step*Math.PI/9)%(2*Math.PI);
    testYaw.setFromAxisAngle(testUp,testAngle);
    plane.quaternion.copy(testAttitude).premultiply(testYaw);
  }
  const startTerrain=performance.now();
  streamTimer+=dt;
  if(!worldLocked&&(!initialWorldReady||flightStarted&&(diagMode<4||geoSpawnPending))){
    if(!geoEnabled||streamTimer>=0.12){streamTimer=0;if(!initialWorldReady)updateTerrain(0,180);else updateTerrain(plane.position.x,plane.position.z);}
    if(geoEnabled)processTerrainWork();
    if(!initialWorldReady)checkStaticWorld();
  }
  try{runStress();}catch(e){stressMode=0;geoError='Upload test: '+e.message;}
  const terrainCost=performance.now()-startTerrain;
  terrainMs=terrainMs*0.9+terrainCost*0.1;terrainPeak=Math.max(terrainPeak,terrainCost);
  hudTimer += dt;
  if (hudTimer > 1.0) {
    hudTimer = 0;
    const traceHudStart=performance.now();if(panelEnabled){traceHudUpdated=drawStats();}traceHudCost=performance.now()-traceHudStart;
    if(!renderer.xr.isPresenting){
    flightEl.textContent = `Скорость: ${(speed*3.6).toFixed(0)} км/ч · Газ: ${(power*100).toFixed(0)}% · AoA: ${(alpha*180/Math.PI).toFixed(1)}° · Slip: ${(beta*180/Math.PI).toFixed(1)}° · Высота над землёй: ${(plane.position.y-terrainHeight(plane.position.x,plane.position.z)).toFixed(0)} м`;
    inputEl.textContent = `Контроллеры: ${controls.controllers} · Правый: ${controls.steerX.toFixed(1)}, ${controls.steerY.toFixed(1)} · Левый: ${controls.throttle.toFixed(1)}`;
    messageEl.textContent = [diagModes[diagMode]+' | XR '+(xrHz||'?')+' Hz | DC '+drawCalls+' (avg '+drawAverage.toFixed(0)+', peak '+drawPeak+') | TRI '+drawTriangles,refreshNote,'Physics '+Math.round(1/physicsDt)+' Hz',geoEnabled?geoSummary()+' · '+geoError:'Физика 6DOF v0.10.41: '+chunks.size+' чанков', modelStatus, lastStatus].filter(Boolean).join(' · ');
    }
  }
  if(photoBytesFrame||photoAllocFrame)photoLampUntil=performance.now()+250;
  uploadLampMat.color.setHex((photoJob||performance.now()<photoLampUntil)?0xff3030:0x36df69);
  updateSpeedNeedle();
  updateInstruments(dt,controls);
  updateVirtualHands(frame,dt);
  updateCabinSun();
  const traceRenderStart=performance.now();drawDiagnosticFrame();
  traceFrame(time,traceWall,rawDt*1000,tracePhys,terrainCost,traceHudCost,performance.now()-traceRenderStart,traceStepCount,traceHudUpdated);
});
renderer.xr.addEventListener('sessionstart', () => { if(!flightStarted||staticWorld&&worldLocked)reset();flightStarted=true;inputMode='controllers';releaseStick();cameraRig.position.copy(seatDefault);cameraRig.quaternion.identity();photoLampUntil=0;if(noFoveation)renderer.xr.setFoveation(0);traceReset();traceHud=false;lastPanelKey='';panelEnabled=true;statsPanel.visible=true;resetRenderStats();syncRefresh(); const session=renderer.xr.getSession();session?.addEventListener('frameratechange',syncRefresh);refreshNote=''; lastTime = null; accumulator=0; previousPosition.copy(currentPosition); previousAttitude.copy(currentAttitude); hud.classList.add('hidden'); document.getElementById('reset').style.display='none'; toggleRefresh(true); });
renderer.xr.addEventListener('sessionend', () => { showTraceReport();flightStarted=desktopFlight;resetRenderStats();physicsDt=1/180; xrHz=0;refreshNote='';lastTime = null; accumulator=0; previousPosition.copy(currentPosition); previousAttitude.copy(currentAttitude); hud.classList.remove('hidden'); document.getElementById('reset').style.display=''; });
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
