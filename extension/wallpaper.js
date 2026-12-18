'use strict';
const $=id=>document.getElementById(id);
const img=$('image'),canvas=$('animation'),shade=$('shade'),videos=[$('video-a'),$('video-b')];
const preview=new URLSearchParams(location.search).has('preview');
let state={...Appearance.defaults},generation=0,mediaKey='',objectURL=null,engine=null,sceneInfo=null;
const presets=['space','tech','nature'];
const show=(el,visible=true)=>el.classList.toggle('visible',visible);
function applyStyle(){
  state=Appearance.normalize(state);
  shade.style.backgroundColor='rgba(0,0,0,'+state.dim/100+')';
  for(const e of [img,canvas,...videos]){
    e.style.objectFit=state.fit==='contain'?'contain':'cover';
    e.style.objectPosition=state.posX+'% '+state.posY+'%';
    e.style.transform=state.zoom===100?'none':'scale('+state.zoom/100+')';
    e.style.transformOrigin=state.posX+'% '+state.posY+'%';
  }
  if(sceneInfo)engine?.resize(sceneInfo.width,sceneInfo.height);
}
function reportInfo(source){
  if(!preview)return;const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;
  if(w&&h)parent.postMessage({type:'ruoai-preview-info',width:w,height:h,duration:Number.isFinite(source.duration)?source.duration:null},location.origin);
}
function cancelEngine(){
  engine?.dispose();engine=null;sceneInfo=null;
  for(const v of videos){v.pause();v.removeAttribute('src');v.load();show(v,false);v.style.opacity='1';v.style.zIndex='1';v.loop=false;}
  show(img,false);img.removeAttribute('src');show(canvas,false);canvas.width=1;canvas.height=1;applyStyle();
  if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}
}
let mirrorActive=false;
const paused=()=>mirrorActive||preview||(state.pauseHidden&&document.hidden);
function mediaReady(el, event, token, assign){
  return new Promise((resolve,reject)=>{
    let done=false;
    const finish=(ok)=>{if(done)return;done=true;clearTimeout(timer);el.removeEventListener(event,onReady);el.removeEventListener('error',onError);ok&&token===generation?resolve():reject(Error('资源解码失败或已切换'));};
    const onReady=()=>finish(true),onError=()=>finish(false);
    const timer=setTimeout(onError,20000);
    el.addEventListener(event,onReady);el.addEventListener('error',onError);assign();
  });
}
async function displayImage(url,token){
  await mediaReady(img,'load',token,()=>{img.src=url;});
  if(token!==generation)return;
  reportInfo(img);show(img,true);
  if(preview){const w=img.naturalWidth,h=img.naturalHeight,scale=Math.min(1,640/w,640/h);canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);show(canvas,true);show(img,false);img.removeAttribute('src');}
}
function videoEngine(url,token){
  let primary=videos[0],next=videos[1],raf=0,disposed=false,transition=null,nextReady=false,nextLoading=false,standbyFailed=false,settingsKey='',loaded=false,prepEpoch=0;
  const valid=()=>!disposed&&token===generation;
  const play=v=>v.play().catch(()=>false);
  const stopTick=()=>{if(raf)cancelAnimationFrame(raf);raf=0;};
  function startTick(){if(valid()&&!paused()&&state.loopMode==='smooth'&&!raf)raf=requestAnimationFrame(tick);}
  function prepare(v){
    nextReady=false;nextLoading=true;const attempt=++prepEpoch;
    const ready=()=>{if(attempt!==prepEpoch||!valid()||v!==next)return;nextLoading=false;nextReady=true;v.pause();};
    if(v.getAttribute('src')===url && v.readyState>=2){
      try{v.currentTime=0;}catch{}
      if(v.seeking)v.addEventListener('seeked',ready,{once:true});else ready();
    }else{
      mediaReady(v,'loadeddata',token,()=>{v.muted=true;v.src=url;v.load();}).then(ready).catch(()=>{if(valid()&&attempt===prepEpoch){nextLoading=false;standbyFailed=true;primary.loop=true;if(primary.ended&&!paused())play(primary);stopTick();}});
    }
  }
  function finish(){
    const old=primary;primary=next;next=old;
    transition=null;primary.style.zIndex='1';primary.style.opacity='1';show(primary,true);
    next.pause();show(next,false);next.style.opacity='0';next.style.zIndex='2';prepare(next);
  }
  function tick(now){
    raf=0;if(!valid()||paused()||state.loopMode!=='smooth'||standbyFailed)return;
    const d=primary.duration,overlap=Appearance.overlap(d,state.fadeMs);
    if(!overlap||!Number.isFinite(d)){primary.loop=true;return;}
    if(!transition&&primary.currentTime>=d-overlap&&nextReady&&!next.seeking){
      transition={last:now,elapsed:0,fade:overlap,playing:false,lastMedia:next.currentTime};
      next.style.zIndex='2';next.style.opacity='0';show(next,true);
      play(next).then(result=>{if(!valid()||!transition)return;if(result===false){standbyFailed=true;primary.loop=true;show(next,false);next.pause();transition=null;}else{transition.playing=true;}});
    }
    if(transition&&next.ended){finish();if(primary.ended){primary.currentTime=0;play(primary);}}
    if(transition){
      const tr=transition;
      // Do not advance the fade until the incoming decoder is actually presenting frames.
      if(tr.playing&&next.readyState>=2&&!next.paused){
        tr.elapsed+=Math.min(.12,Math.max(0,next.currentTime-tr.lastMedia));
        const progress=Math.min(1,tr.elapsed/tr.fade);
        next.style.opacity=String(Appearance.ease(progress));
        if(progress>=1)finish();
      }
      tr.last=now;tr.lastMedia=next.currentTime;
    }
    // Hold the last decoded frame while standby catches up, not a black frame.
    if(primary.ended&&!transition&&!nextReady&&!nextLoading){primary.loop=true;try{primary.currentTime=0;}catch{}play(primary);}
    startTick();
  }
  function sync(){
    if(!valid()||!loaded)return;
    const key=state.loopMode+(paused()?':pause':':play');
    if(settingsKey===key)return;settingsKey=key;
    stopTick();
    if(paused()){
      primary.pause();next.pause();return;
    }
    if(state.loopMode==='native'){
      if(transition){if(Number(next.style.opacity)>.5){const old=primary;primary=next;next=old;}transition=null;}
      primary.style.opacity='1';primary.style.zIndex='1';show(primary,true);next.pause();show(next,false);prepEpoch++;next.removeAttribute('src');next.load();nextReady=false;nextLoading=false;primary.loop=true;play(primary);return;
    }
    primary.loop=standbyFailed;
    if(!nextReady&&!nextLoading&&!standbyFailed)prepare(next);
    play(primary);
    if(transition){transition.last=performance.now();play(next).then(r=>{if(transition)transition.playing=r!==false;});}
    startTick();
  }
  const api={dispose(){disposed=true;stopTick();},sync};
  api.ready=async()=>{
    primary.muted=true;await mediaReady(primary,'loadeddata',token,()=>{primary.src=url;primary.load();});
    if(!valid())return;loaded=true;reportInfo(primary);show(primary,true);primary.style.opacity='1';primary.style.zIndex='1';
    if(preview){primary.pause();return;}
    sync();
  };
  return api;
}
// Decode short animated images at their original dimensions, cache under a strict
// memory budget, and blend the tail with the next head on a native-pixel canvas.
async function animatedEngine(blob,token){
  if(preview||typeof ImageDecoder==='undefined'||!['image/gif','image/webp','image/png','image/avif'].includes(blob.type))return null;
  if(blob.size>30*1024*1024)return null;
  let decoder,frames=[];
  try{
    if(!await ImageDecoder.isTypeSupported(blob.type))return null;
    decoder=new ImageDecoder({data:blob.stream(),type:blob.type,preferAnimation:true});
    await decoder.tracks.ready;
    if(token!==generation)return null;
    await decoder.completed;
    const track=decoder.tracks.selectedTrack,count=track?.frameCount||0;
    if(count<2||count>400)return null;
    const first=await decoder.decode({frameIndex:0});
    const w=first.image.displayWidth,h=first.image.displayHeight;
    const bytes=w*h*4*count;
    if(!w||!h||bytes>128*1024*1024){first.image.close();return null;}
    const ends=[];let total=0;
    for(let i=0;i<count;i++){
      const result=i===0?first:await decoder.decode({frameIndex:i});
      try{
        if(token!==generation)throw Error('已切换');
        const duration=Math.max(.02,(result.image.duration||100000)/1e6);
        frames.push(await createImageBitmap(result.image));total+=duration;ends.push(total);
      }finally{result.image.close();}
    }
    if(token!==generation)throw Error('已切换');
    const ctx=canvas.getContext('2d',{alpha:false});canvas.width=w;canvas.height=h;
    let raf=0,disposed=false,elapsed=0,last=0,previous='',mode='';
    function draw(){
      const mix=state.loopMode==='native'?{a:Appearance.frameIndex(ends,elapsed%total),b:0,alpha:0}:Appearance.frameBlend(ends,elapsed,state.fadeMs/1000);
      const key=mix.a+':'+mix.b+':'+mix.alpha.toFixed(3);
      if(key===previous)return;previous=key;
      ctx.globalAlpha=1;ctx.clearRect(0,0,w,h);ctx.drawImage(frames[mix.a],0,0);
      if(mix.alpha>0){ctx.globalAlpha=mix.alpha;ctx.drawImage(frames[mix.b],0,0);ctx.globalAlpha=1;}
    }
    function loop(now){raf=0;if(disposed||paused()||token!==generation)return;if(last)elapsed+=Math.min(.15,(now-last)/1000);last=now;draw();raf=requestAnimationFrame(loop);}
    function sync(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;draw();if(!paused()&&!disposed)raf=requestAnimationFrame(loop);}
    draw();show(canvas,true);show(img,false);sync();
    return {dispose(){disposed=true;if(raf)cancelAnimationFrame(raf);for(const frame of frames)frame.close();frames=[];},sync};
  }catch(e){for(const frame of frames)frame.close();return null;}
  finally{decoder?.close();}
}
async function render(){
  applyStyle();
  const fallback=chrome.runtime.getURL('assets/'+(presets.includes(state.preset)?state.preset:'space')+'.svg');
  const m=state.enabled&&state.preset==='custom'&&state.media&&/^(image|video|scene)$/.test(state.media.kind)?state.media:null;
  const key=m?(m.id||m.data)+(m.kind==='image'?':'+state.loopMode:m.kind==='scene'?':scripts='+state.sceneScripts+':layers='+state.layerMotion:''):fallback;
  if(mediaKey===key){engine?.sync();return;}
  if(!preview&&state.pauseHidden&&document.hidden){engine?.sync();return;}
  mediaKey=key;const token=++generation;cancelEngine();
  let blob=null,url=fallback;
  let base=null,detail='';
  const publish=(status,extra={})=>{
    if(token!==generation||preview||(document.hidden&&!['static','error'].includes(status))||m?.kind!=='scene')return;
    chrome.storage.local.set({sceneRuntime:{mediaId:m.id,status,at:Date.now(),...extra}}).catch(()=>{});
  };
  try{
    if(m?.kind==='scene'){
      if(preview){await displayImage(/^data:image\/jpeg;base64,/.test(m.poster||'')?m.poster:fallback,token);return;}
      publish('loading');
      blob=await MediaStore.load(m);
      if(token!==generation)return;
      if(!blob)throw Error('未找到原始场景文件');
      if(!m.format&&!state.sceneScripts&&state.layerMotion!==false){
        publish('loading',{stage:'解析图层和动态遮罩'});
        const fast=await Layers.open(blob,canvas,()=>token===generation).catch(e=>{detail='分层解码：'+e.message+'。';return null});
        if(token!==generation){fast?.dispose();return}
        if(fast){
          engine=fast;sceneInfo={width:fast.width,height:fast.height,mode:'layers'};
          fast.stats=fps=>publish('ready',{...sceneInfo,fps,running:true});
          fast.error=message=>publish('static',{...sceneInfo,message:'动态绘制：'+message});
          show(canvas);applyStyle();publish('ready',sceneInfo);fast.sync();return;
        }
      }
      if(!m.format){
        base=await SceneBase.extract(blob).catch(()=>null);
        if(!base&&token===generation)base=await Layers.open(blob,null,()=>token===generation,true).catch(()=>null);
      }
      if(token!==generation)return;
      if(base)objectURL=URL.createObjectURL(base.image);
      await displayImage(objectURL||fallback,token);
      if(token!==generation)return;
      publish('loading',{base:!!base,stage:'启动隔离渲染器'});
      engine=ScenePlayer.create({stage:$('stage'),blob,media:m,
        settings:()=>({...state,paused:paused()}),
        onReady:info=>{
          if(token!==generation)return;
          sceneInfo=info;show(img,false);show(canvas,false);applyStyle();publish('ready',info);
        },
        onError:message=>{
          if(token!==generation)return;
          sceneInfo=null;show(img,true);publish(base?'static':'error',{message:detail+message,width:base?.width,height:base?.height});
        },
        onStats:stat=>{if(sceneInfo)publish('ready',{...sceneInfo,...stat});}
      });
      return;
    }
    if(m){
      if(preview&&/^data:image\/jpeg;base64,/.test(m.poster||'')){await displayImage(m.poster,token);return;}
      if(m.id)blob=await MediaStore.load(m);
      else if(/^data:(image|video)\//.test(m.data||''))blob=await(await fetch(m.data)).blob();
      if(token!==generation)return;
      if(!blob)throw Error('无效壁纸资源');url=objectURL=URL.createObjectURL(blob);
    }
    if(m?.kind==='video'){
      const video=videoEngine(url,token);engine=video;await video.ready();
    }else{
      // Show native image immediately, then upgrade supported animations without
      // touching the original pixels or re-encoding the file.
      await displayImage(url,token);
      if(blob&&token===generation&&!preview&&state.loopMode==='smooth'){
        const animated=await animatedEngine(blob,token);
        if(token!==generation)animated?.dispose();
        else if(animated){engine=animated;img.removeAttribute('src');}
      }
    }
  }catch(e){
    if(token!==generation)return;
    console.warn('Ruoai 壁纸读取失败',e);
    const message=String(e.message||e).slice(0,220);
    if(base&&img.naturalWidth){show(img,true);publish('static',{message,width:base.width,height:base.height});return;}
    publish('error',{message});cancelEngine();try{await displayImage(fallback,token);}catch{}
  }
}
let adapt;
window.addEventListener('resize',()=>{
  applyStyle();clearTimeout(adapt);
  if(sceneInfo?.mode==='layers')adapt=setTimeout(()=>{
    if(sceneInfo?.mode!=='layers'||document.hidden)return;
    const ratio=Math.max(innerWidth/canvas.width,innerHeight/canvas.height)*devicePixelRatio;
    if(ratio>1.15&&canvas.width<sceneInfo.width&&canvas.height<sceneInfo.height){mediaKey='';render()}
  },350);
});
document.addEventListener('visibilitychange',()=>{engine?.sync();render();});
window.addEventListener('pagehide',()=>{generation++;mediaKey='';cancelEngine();});
window.addEventListener('pageshow',e=>{if(e.persisted)render();});
Appearance.read().then(s=>{state=s;render();});
chrome.storage.onChanged.addListener((changes,area)=>{if(area!=='local')return;let changed=false;if(changes.retryScene&&state.media?.kind==='scene'){mediaKey='';changed=true;}for(const k of Object.keys(Appearance.defaults))if(k in changes){state[k]=changes[k].newValue??Appearance.defaults[k];changed=true;}if(changed)render();});
