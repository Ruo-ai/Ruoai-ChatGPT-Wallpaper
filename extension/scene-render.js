'use strict';
// This document is a manifest sandbox page and has an opaque origin. It has no
// Chrome APIs, no ChatGPT data, and its CSP prohibits external network requests.
(() => {
  // Some engine feature-detection accesses the CacheStorage getter. Opaque
  // sandbox origins intentionally cannot access persistent cache storage.
  // Expose its absence rather than relax the sandbox or share a privileged origin.
  try{void window.caches;}catch{Object.defineProperty(window,'caches',{value:undefined,configurable:true});}
  const host=document.getElementById('wp');
  let player=null,channel=null,port=null,started=false,settings={fit:'contain',fps:30,paused:false},failed=false,disposed=false;
  const send=(type,data={})=>{if(port&&channel)port.postMessage({type,channel,...data});};
  const normalize=m=>({fit:m.fit==='cover'?'cover':'contain',fps:[15,30,60].includes(Number(m.fps))?Number(m.fps):30,paused:m.paused===true});
  function sync(){if(!player||disposed)return;player.setFit(settings.fit);player.setFps(settings.fps);if(settings.paused)player.pause();else player.resume();}
  function fail(e){if(disposed||failed)return;failed=true;try{player?.destroy({releasePkgCache:true});}catch{}send('scene-error',{message:String(e?.message||e||'场景渲染失败').slice(0,220)});}
  addEventListener('message',async event=>{
    if(port||(event.source&&event.source!==parent)||!/^chrome-extension:\/\/[a-p]{32}$/.test(event.origin))return;
    if(event.data?.type!=='scene-connect'||!event.ports[0])return;
    channel=event.data.channel;port=event.ports[0];port.onmessage=receive;
    send('scene-hello');
  });
  async function receive(event){
    const m=event.data;if(!m||m.channel!==channel)return;
    if(m.type==='scene-init'&&!started&&typeof m.channel==='string'&&m.bytes instanceof ArrayBuffer&&m.bytes.byteLength>12&&m.bytes.byteLength<=200*1024*1024){
      started=true;settings=normalize(m);const api=window.WebWallGL;
      if(!api?.mount||!api?.bytesSource){fail('WebWallGL 3.2.0 未加载');return;}
      try{
        // Force scene type even if user-provided metadata is misleading.
        const project=m.project&&typeof m.project==='object'?{...m.project,type:'scene',file:'scene.pkg'}:{type:'scene',file:'scene.pkg'};
        const dir=m.format?ProjectRender.unpack(m.bytes):null;
        const source=m.format==='loose'?ProjectRender.scene(dir,project,m.key):api.bytesSource(m.bytes,project,m.key);
        player=m.format==='web'?await ProjectRender.web(dir,host,m.project):await api.mount(host,{source,fit:settings.fit,fps:settings.fps,renderDpr:1,volume:0,scripts:m.scripts===true,localAssets:'off',autoQuality:false,videoTexScale:1,bake:false,mountTimeoutMs:65000,webSandbox:'strict',onError:fail});
        if(disposed||failed){player?.destroy({releasePkgCache:true});return;}
        sync();
        const info=player.info||{},width=Number(info.width)||player.canvas?.width||0,height=Number(info.height)||player.canvas?.height||0;
        send('scene-ready',{width,height});
        heartbeat=setInterval(()=>{if(!failed&&!disposed&&player){const stat=player.stats||{};send('scene-stats',{fps:Number(stat.fps)||0,running:!!stat.running});}},2000);
      }catch(e){fail(e);}
    }else if(started&&m.channel===channel){
      if(m.type==='scene-config'){settings=normalize(m);sync();}
      if(m.type==='scene-dispose'){disposed=true;clearInterval(heartbeat);try{player?.destroy({releasePkgCache:true});}catch{}}
    }
  }
  let heartbeat=0;
  addEventListener('pagehide',()=>{disposed=true;clearInterval(heartbeat);try{player?.destroy({releasePkgCache:true});}catch{};});
})();
