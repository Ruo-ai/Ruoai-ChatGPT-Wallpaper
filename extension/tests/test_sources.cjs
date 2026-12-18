'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const base=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(base,f),'utf8');
const memory={};
class Reader{async readAsDataURL(blob){this.result='data:'+blob.type+';base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');this.onload();}}
const doc={createElement(tag){if(tag==='canvas')return {width:0,height:0,getContext:()=>({drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,cG9zdGVy'};
  const el={videoWidth:3840,videoHeight:2160,naturalWidth:3840,naturalHeight:2160,duration:8,pause(){},removeAttribute(){}};
  Object.defineProperty(el,'src',{set(){queueMicrotask(()=>tag==='video'?el.onloadeddata?.():el.onload?.());}});return el;}};
const ctx=vm.createContext({console,File,Blob,FileReader:Reader,URL,crypto:crypto.webcrypto,atob,TextDecoder,document:doc,setTimeout,clearTimeout,chrome:{storage:{local:{get:async q=>typeof q==='string'?{[q]:memory[q]}:{...q,...memory},set:async p=>Object.assign(memory,p),remove:async ks=>ks.forEach(k=>delete memory[k])}}}});
vm.runInContext(read('media-store.js'),ctx);vm.runInContext(read('library-core.js'),ctx);
const media=vm.runInContext('MediaStore',ctx),library=vm.runInContext('LibraryCore',ctx);
function fixture(path,body){const file=new File([body],path.split('/').pop());Object.defineProperty(file,'webkitRelativePath',{value:path});return file;}
(async()=>{
const original=crypto.randomBytes(3*1024*1024+17);
const f=new File([original],'original.mp4',{type:'video/mp4'});
const stored=await media.save(f);
assert.equal(stored.width,3840);assert.equal(stored.height,2160);assert.equal(stored.duration,8);assert.equal(stored.chunks,2);assert(stored.poster.startsWith('data:image/jpeg'));
const restored=Buffer.from(await (await media.load(stored)).arrayBuffer());
assert(restored.equals(original),'original bytes must be preserved');
const list=await library.scan([
 fixture('431960/1/project.json',JSON.stringify({title:'Video',type:'video',file:'original.mp4',preview:'preview.gif'})),
 fixture('431960/1/original.mp4','video'),fixture('431960/1/preview.gif','tiny'),
 fixture('431960/2/project.json',JSON.stringify({title:'Scene',type:'scene',file:'scene.pkg',preview:'preview.gif'})),
 fixture('431960/2/scene.pkg','pkg'),fixture('431960/2/preview.gif','gif'),fixture('431960/2/sub/wall.mp4','replacement video'),
 fixture('431960/3/project.json',JSON.stringify({title:'Scene only',type:'scene',file:'scene.pkg',preview:'preview.gif'})),
 fixture('431960/3/scene.pkg','pkg'),fixture('431960/3/preview.gif','gif')
]);
assert.equal(list.find(x=>x.title==='Video').media.name,'original.mp4');
assert.equal(list.find(x=>x.title==='Scene').media,null);
assert.equal(list.find(x=>x.title==='Scene').embedded.name,'wall.mp4');
assert.equal(list.find(x=>x.title==='Scene only').embedded,null);
assert.equal(list.find(x=>x.title==='Scene only').preview.name,'preview.gif');
assert.equal(list.find(x=>x.title==='Scene').pkg.name,'scene.pkg');
const pkg=Buffer.concat([Buffer.from([8,0,0,0]),Buffer.from('PKGV0012'),Buffer.from([0,0,0,0]),crypto.randomBytes(2*1024*1024)]);
const storedScene=await media.saveScene(new File([pkg],'scene.pkg'),{type:'scene',file:'scene.pkg'},null,{source:'wallpaper-engine'});
assert.equal(storedScene.kind,'scene');assert.equal(storedScene.chunks,2);
assert(Buffer.from(await (await media.load(storedScene)).arrayBuffer()).equals(pkg));
await assert.rejects(media.saveScene(new File(['invalid file bytes'],'scene.pkg')),/PKGV/);
console.log('PASS storage: 4K metadata, small poster only for popup, multi-chunk byte-for-byte original preservation; source classification and explicit Scene fallback');
})().catch(e=>{console.error(e);process.exitCode=1;});
