'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const base=path.join(__dirname,'..'),read=file=>fs.readFileSync(path.join(base,file),'utf8');
const tick=()=>new Promise(setImmediate);
class El {
  constructor(kind='div'){
    this.kind=kind;this.style={};this.attrs={};this.listeners={};this.classes=new Set();this.classList={toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c)};
    this.videoWidth=1920;this.videoHeight=1080;this.naturalWidth=1920;this.naturalHeight=1080;this.duration=4;this.currentTime=0;this.readyState=0;this.paused=true;this.seeking=false;this.loop=false;this.width=1;this.height=1;this.draws=[];
  }
  get ended(){return this.currentTime>=this.duration;}
  set src(v){this.attrs.src=v;if(this.kind==='img')queueMicrotask(()=>this.emit('load'));}
  get src(){return this.attrs.src||'';}
  getAttribute(k){return this.attrs[k];}
  removeAttribute(k){delete this.attrs[k];if(k==='src')this.readyState=0;}
  load(){if(this.attrs.src){this.readyState=2;this.currentTime=0;queueMicrotask(()=>this.emit('loadeddata'));}}
  addEventListener(k,fn,opts){(this.listeners[k]??=[]).push({fn,once:opts?.once});}
  removeEventListener(k,fn){this.listeners[k]=(this.listeners[k]||[]).filter(x=>x.fn!==fn);}
  emit(k){for(const l of [...(this.listeners[k]||[])]){if(l.once)this.removeEventListener(k,l.fn);l.fn();}}
  play(){this.paused=false;if(this.ended)this.currentTime=0;return Promise.resolve();}
  pause(){this.paused=true;}
  getContext(){return {globalAlpha:1,drawImage:(...args)=>this.draws.push(args[0]),clearRect(){}};}
  toDataURL(){return 'data:image/jpeg;base64,AA==';}
}
function setup(initial,kind='video',options={}){
  const els=Object.fromEntries(['image','animation','edge','shade','stage','video-a','video-b'].map(id=>[id,new El(id.startsWith('video')?'video':id==='image'?'img':id==='animation'?'canvas':'div')]));
  const storage={...initial},callbacks=[],rafs=new Map();let seq=0,now=0,revoked=0,loadCount=0,closed=0;
  const doc=new El();doc.hidden=false;doc.getElementById=id=>els[id];doc.createElement=tag=>new El(tag);
  const win=new El();
  const fakeURL={createObjectURL:()=> 'blob:sample-'+(++seq),revokeObjectURL:()=>revoked++};
  class MockDecoder{
    static async isTypeSupported(){return true;}
    constructor(){this.tracks={ready:Promise.resolve(),selectedTrack:{frameCount:10}};this.completed=Promise.resolve();}
    async decode({frameIndex}){return {image:{displayWidth:320,displayHeight:180,duration:100000,frameIndex,close(){}}};}
    close(){}
  }
  const ctx={document:doc,window:win,location:{search:options.preview?'?preview=1':'',origin:'chrome-extension://test'},parent:{postMessage(){}},
    URL:fakeURL,URLSearchParams,Blob,fetch,console,setTimeout,clearTimeout,performance:{now:()=>now},requestAnimationFrame:f=>{rafs.set(++seq,f);return seq;},cancelAnimationFrame:id=>rafs.delete(id),
    chrome:{runtime:{getURL:p=>'chrome-extension://test/'+p},storage:{local:{
      get:async keys=>Array.isArray(keys)?Object.fromEntries(keys.filter(k=>k in storage).map(k=>[k,storage[k]])):{...keys,...storage},
      set:async patch=>{const changes={};for(const k in patch){changes[k]={oldValue:storage[k],newValue:patch[k]};storage[k]=patch[k];}callbacks.forEach(f=>f(changes,'local'));}},onChanged:{addListener:f=>callbacks.push(f)}}},
    MediaStore:{load:async()=>{loadCount++;return new Blob(['dummy'],{type:kind==='video'?'video/mp4':'image/gif'});}},
    ImageDecoder:options.decode===false?undefined:MockDecoder,createImageBitmap:async image=>({width:image.displayWidth,height:image.displayHeight,frameIndex:image.frameIndex,close(){closed++;}})
  };
  vm.createContext(ctx);vm.runInContext(read('appearance.js'),ctx);vm.runInContext(read('wallpaper.js'),ctx);
  const advance=async (seconds)=>{for(let passed=0;passed<seconds-1e-8;passed+=.025){
    now+=25;for(const v of [els['video-a'],els['video-b']])if(!v.paused){v.currentTime+=.025;if(v.currentTime>=v.duration){if(v.loop)v.currentTime%=v.duration;else{v.currentTime=v.duration;v.paused=true;}}}
    const list=[...rafs.values()];rafs.clear();for(const f of list)f(now);await tick();
  }};
  return {ctx,els,storage,doc,win,advance,change:patch=>ctx.chrome.storage.local.set(patch),stats:()=>({revoked,loadCount,closed,rafs:rafs.size})};
}
(async()=>{
 const media={id:'test',kind:'video',type:'video/mp4',size:123,chunks:1};
 const s=setup({enabled:true,preset:'custom',media,dim:60,fit:'cover'});
 await tick();await tick();await tick();
 assert.equal(s.storage.fit,'desktop');assert.equal(s.storage.dim,35);assert.equal(s.storage.media,media);
 const [a,b]=[s.els['video-a'],s.els['video-b']];
 assert(a.classes.has('visible'));assert(!a.paused);assert(b.paused);
 assert.equal(a.style.objectFit,'cover');assert.equal(s.els['edge'].style.opacity,undefined);
 assert.equal(s.stats().loadCount,1);
 await s.advance(3.6);assert(b.classes.has('visible'),'incoming should be visible before tail ends');
 const alpha=Number(b.style.opacity);assert(alpha>0&&alpha<1,'crossfade must occur');
 await s.advance(.8);assert(b.classes.has('visible')&&!a.classes.has('visible'));assert(a.paused&&!b.paused);
 await s.change({posX:10,posY:90,zoom:112,dim:28});assert.equal(b.style.objectPosition,'10% 90%');assert.equal(b.style.transform,'scale(1.12)');assert.equal(s.stats().loadCount,1);
 s.doc.hidden=true;s.doc.emit('visibilitychange');assert(a.paused&&b.paused);
 const before=b.currentTime;await s.advance(.4);assert.equal(b.currentTime,before);
 s.doc.hidden=false;s.doc.emit('visibilitychange');await tick();assert(!b.paused);
 await s.change({loopMode:'native'});assert(b.loop&&!a.classes.has('visible'));assert(!a.src);
 await s.change({loopMode:'smooth'});await tick();assert(!b.loop);
 await s.change({preset:'space'});await tick();assert(a.paused&&b.paused);assert(!a.src&&!b.src);assert(s.stats().revoked>=1);
 console.log('PASS video: legacy migration, native-size style, preloaded crossfade, swap, pan/zoom, visibility pause, native loop, disposal');
 const gif=setup({enabled:true,preset:'custom',media:{id:'gif',kind:'image',type:'image/gif',size:1,chunks:1},fit:'smart',renderSchema:2},'image');
 await tick();await tick();await tick();await tick();
 assert(gif.els.animation.classes.has('visible'));
 assert.equal(gif.els.animation.width,320);assert.equal(gif.els.animation.height,180);
 assert(!gif.els.image.src);
 await gif.advance(2);assert(gif.els.animation.draws.length>10);
 await gif.change({loopMode:'native'});await tick();await tick();assert(gif.els.image.classes.has('visible'));assert.equal(gif.stats().closed,10);
 console.log('PASS animated images: native-resolution canvas, frame timing, disposal, native fallback');
 const fallback=setup({enabled:true,preset:'custom',media:{id:'gif',kind:'image',type:'image/gif'},fit:'smart',renderSchema:2},'image',{decode:false});await tick();await tick();assert(fallback.els.image.classes.has('visible'));assert.equal(fallback.els.image.style.objectFit,'cover');assert.equal(fallback.storage.posY,50);assert(!fallback.els.animation.classes.has('visible'));
 const config=vm.runInContext('Appearance',s.ctx),ends=[.1,.2,.3,.4,.5,.6,.7,.8,.9,1];
 for(const duration of [.12,.5,1,4,15]){const overlap=config.overlap(duration,650);assert(overlap<=duration*.22+1e-9);}
 const fade=config.overlap(1,650),period=1-fade;
 const end=config.frameBlend(ends,period-1e-6,.65),start=config.frameBlend(ends,0,.65);
 assert(end.alpha>.999);assert.equal(end.b,start.a);
 for(let i=0;i<100;i++){const r=config.frameBlend(ends,i*.013,.65);assert(r.alpha>=0&&r.alpha<=1);assert(r.a>=0&&r.a<ends.length);}
 console.log('PASS timeline: bounded overlap and continuity at loop boundary; unsupported animation native fallback');
})().catch(e=>{console.error(e);process.exitCode=1;});
