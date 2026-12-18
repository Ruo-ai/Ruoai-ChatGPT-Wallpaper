'use strict';
// Extension-local storage shared by popup, library and embedded wallpaper renderer.
const MediaStore = (() => {
  const LIMIT=200*1024*1024, CHUNK=2*1024*1024, SCENE_TYPE='application/x-wallpaper-engine-scene';
  const types={apng:'image/png',jfif:'image/jpeg',mkv:'video/x-matroska',ogg:'video/ogg',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',bmp:'image/bmp',mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',mov:'video/quicktime',ogv:'video/ogg'};
  const mime=f=>types[(f.name||'').split('.').pop().toLowerCase()]||'';
  const key=(id,i)=>`ruoai-media:${id}:${i}`;
  const read=f=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(f);});
  async function validate(file){
    const type=mime(file);if(!type)throw Error('不支持此文件格式');if(!file.size||file.size>LIMIT)throw Error('文件为空或超过 200 MB');
    const url=URL.createObjectURL(file.slice(0,file.size,type));
    try{return await new Promise((resolve,reject)=>{
      const video=type.startsWith('video/'),el=document.createElement(video?'video':'img');
      let done=false;const timer=setTimeout(()=>finish(false),15000);
      function finish(ok){
        if(done)return;done=true;clearTimeout(timer);el.onerror=null;el.onloadeddata=null;el.onload=null;
        if(!ok){el.removeAttribute('src');reject(Error('浏览器无法解码该文件'));return;}
        const width=video?el.videoWidth:el.naturalWidth,height=video?el.videoHeight:el.naturalHeight;
        const duration=video&&Number.isFinite(el.duration)?el.duration:null;
        let poster=null;try{const c=document.createElement('canvas'),scale=Math.min(1,640/width,640/height);c.width=Math.max(1,Math.round(width*scale));c.height=Math.max(1,Math.round(height*scale));c.getContext('2d').drawImage(el,0,0,c.width,c.height);poster=c.toDataURL('image/jpeg',.85);}catch{}
        if(video)el.pause();el.removeAttribute('src');resolve({type,width,height,duration,poster});
      }
      el.onerror=()=>finish(false);if(video){el.muted=true;el.preload='auto';el.onloadeddata=()=>finish(true);}else el.onload=()=>finish(true);el.src=url;
    });}finally{URL.revokeObjectURL(url);}
  }
  async function remove(media){if(media?.id&&Number.isInteger(media.chunks)&&media.chunks>0&&media.chunks<=Math.ceil(LIMIT/CHUNK))await chrome.storage.local.remove(Array.from({length:media.chunks},(_,i)=>key(media.id,i)));}
  async function save(file,details={},progress=()=>{}){
    const probe=await validate(file);
    return persist(file,{...probe,kind:probe.type.startsWith('video/')?'video':'image',...details},progress);
  }
  async function saveScene(file,project=null,preview=null,details={},progress=()=>{}){
    if(!file||!/\.pkg$/i.test(file.name)||file.size<16||file.size>LIMIT)throw Error('请选择 200 MB 以内的原始 scene.pkg 文件');
    const header=new Uint8Array(await file.slice(0,32).arrayBuffer()),n=new DataView(header.buffer).getInt32(0,true);
    if(n!==8||!/^PKGV[0-9]{4}$/.test(new TextDecoder().decode(header.slice(4,4+n))))throw Error('不是有效的 Wallpaper Engine PKGV 场景容器');
    let poster=null;
    if(preview&&mime(preview).startsWith('image/')&&preview.size<=20*1024*1024)try{poster=(await validate(preview)).poster;}catch{}
    const clean=project&&typeof project==='object'&&JSON.stringify(project).length<1024*1024?{...project,type:'scene',file:'scene.pkg'}:{type:'scene',file:'scene.pkg'};
    return persist(file,{kind:'scene',type:SCENE_TYPE,project:clean,poster,...details},progress);
  }
  async function catalog(){
    const {savedWallpapers=[],media=null}=await chrome.storage.local.get({savedWallpapers:[],media:null});
    const items=Array.isArray(savedWallpapers)?savedWallpapers.filter(m=>m?.id):[];
    return media?.id&&!items.some(m=>m.id===media.id)?[media,...items]:items;
  }
  const locked=fn=>navigator.locks.request('ruoai-wallpaper-catalog',fn);
  async function select(id){return locked(async()=>{const items=await catalog(),media=items.find(m=>m.id===id);if(!media)throw Error('壁纸不存在');const updated={...media,uses:(media.uses||0)+1,lastUsed:Date.now()};await chrome.storage.local.set({savedWallpapers:items.map(m=>m.id===id?updated:m),media:updated,preset:'custom',enabled:true,sceneRuntime:null});return updated;});}
  async function forget(id){return locked(async()=>{const items=await catalog(),media=items.find(m=>m.id===id);if(!media)return;const current=(await chrome.storage.local.get({media:null})).media;const patch={savedWallpapers:items.filter(m=>m.id!==id)};if(current?.id===id)Object.assign(patch,{media:null,preset:'space',sceneRuntime:null});await chrome.storage.local.set(patch);await remove(media);});}
  async function reset(){return locked(async()=>{const items=await catalog();await chrome.storage.local.set({...Appearance.defaults,savedWallpapers:items,sceneRuntime:null});});}
  async function persist(file,details,progress){return locked(()=>persistLocked(file,details,progress));}
  async function persistLocked(file,details,progress){
    const {downloadOnly=false,...metadata}=details;
    const items=await catalog();
    const existing=metadata.libraryId&&items.find(m=>m.libraryId===metadata.libraryId&&m.title===metadata.title&&m.libraryMode===metadata.libraryMode);
    if(existing){if(downloadOnly)return existing;const updated={...existing,uses:(existing.uses||0)+1,lastUsed:Date.now()};await chrome.storage.local.set({savedWallpapers:items.map(m=>m.id===updated.id?updated:m),media:updated,enabled:true,preset:"custom",sceneRuntime:null});return updated;}
    const id=crypto.randomUUID(),chunks=Math.ceil(file.size/CHUNK),media={id,chunks,name:file.name,size:file.size,...metadata,uses:downloadOnly?0:1,lastUsed:downloadOnly?0:Date.now()};
    let written=0;
    try{for(let i=0;i<chunks;i++){const data=await read(file.slice(i*CHUNK,(i+1)*CHUNK,'application/octet-stream'));await chrome.storage.local.set({[key(id,i)]:data.split(',')[1]});written++;progress(written/chunks);}await chrome.storage.local.set({savedWallpapers:[media,...items],...(downloadOnly?{}:{enabled:true,preset:"custom",media,sceneRuntime:null})});}catch(e){if(written)await remove({id,chunks:written}).catch(()=>{});throw e;}
    return media;
  }
  async function load(media){
    if(!media?.id||!Number.isInteger(media.chunks)||media.chunks<1||media.chunks>Math.ceil(LIMIT/CHUNK)||!([...Object.values(types),SCENE_TYPE]).includes(media.type))throw Error('无效资源');
    const parts=[];for(let i=0;i<media.chunks;i++){const k=key(media.id,i),v=(await chrome.storage.local.get(k))[k];if(typeof v!=='string')throw Error('资源不完整');const raw=atob(v),bytes=new Uint8Array(raw.length);for(let j=0;j<raw.length;j++)bytes[j]=raw.charCodeAt(j);parts.push(bytes);}return new Blob(parts,{type:media.type});
  }
  async function saveProject(e,details,progress){
    if(!e.entry||!e.assets.length||e.assets.length>5000)throw Error('缺少项目入口或文件过多');
    let offset=0;const list=[],parts=[];
    for(const [path,file] of e.assets){list.push([path,offset,file.size]);offset+=file.size;parts.push(file);}
    const header=new TextEncoder().encode(JSON.stringify({entry:e.entry,list}));
    const file=new File([new Uint32Array([header.length]),header,...parts],e.entry.split('/').pop());
    if(file.size>LIMIT||header.length>2000000)throw Error('项目过大，最大 200 MiB');
    if(e.type==='scene'){const json=JSON.parse((await e.assets.find(([p])=>p===e.entry)[1].text()).replace(/^\uFEFF/,''));if(!json.general&&!json.objects)throw Error('场景入口无效');}
    let poster=null;if(e.preview&&e.preview.size<20971520)try{poster=(await validate(e.preview)).poster;}catch{}
    return persist(file,{...details,kind:'scene',type:SCENE_TYPE,format:e.type==='web'?'web':'loose',project:e.project,poster},progress);
  }
  return {catalog,select,forget,reset,saveProject,LIMIT,mime,validate,save,saveScene,load,remove};
})();
