'use strict';
// Trusted extension-side adapter. Only the verified child receives scene data.
const ScenePlayer=(()=>{
  function create({stage,blob,media,settings,onReady,onError,onStats}){
    const frame=document.createElement('iframe');frame.className='scene-render-layer';frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('aria-hidden','true');frame.setAttribute('tabindex','-1');frame.setAttribute('title','Isolated WebWallGL wallpaper renderer');
    const link=new MessageChannel();
    const channel=crypto.randomUUID();let disposed=false,initialized=false,ready=false,timeout=0,lastKey='';
    const message=type=>({type,channel,fit:settings().fit==='desktop'?'cover':'contain',fps:settings().sceneFps,paused:settings().paused});
    function fail(err){if(disposed)return;onError(String(err).slice(0,220));dispose();}
    function scheduleTimeout(){clearTimeout(timeout);timeout=setTimeout(()=>fail('场景首帧超时，请检查 WebGL2 和资源完整性'),80000);}
    function sync(){
      if(disposed||!initialized)return;
      const data=message('scene-config'),key=JSON.stringify(data);
      if(key!==lastKey){lastKey=key;link.port1.postMessage(data);}
    }
    function resize(width,height){
      if(!width||!height)return;
      const s=settings(),w=stage.clientWidth,h=stage.clientHeight;
      if(!w||!h)return;
      if(media.format==='web'){
        Object.assign(frame.style,{width:w+'px',height:h+'px',left:'0',top:'0',transformOrigin:s.posX+'% '+s.posY+'%',transform:'scale('+s.zoom/100+')'});return;
      }
      // Desktop mode only crops the desktop viewport to the browser. The engine
      // alone frames the scene, including projects with automatic projection.
      const desktop=s.fit==='desktop';
      const sw=desktop?(screen.width||w):width,sh=desktop?(screen.height||h):height;
      const scale=(s.fit==='contain'?Math.min:Math.max)(w/sw,h/sh)*s.zoom/100;
      const rw=sw*scale,rh=sh*scale;
      // Use physical pixels inside WebGL and convert once to CSS pixels outside.
      const density=Math.min(Math.max(1,window.devicePixelRatio||1),4096/Math.max(rw,rh));
      const px=Math.max(1,Math.round(rw*density)),py=Math.max(1,Math.round(rh*density));
      Object.assign(frame.style,{width:px+'px',height:py+'px',left:(w-rw)*s.posX/100+'px',
        top:(h-rh)*s.posY/100+'px',right:'auto',bottom:'auto',transformOrigin:'0 0',
        transform:'scale('+rw/px+','+rh/py+')'});
    }
    frame.addEventListener('load',()=>{
      if(disposed||initialized)return;
      frame.contentWindow.postMessage({type:'scene-connect',channel},'*',[link.port2]);
    },{once:true});
    link.port1.onmessage=async e=>{
      const data=e.data;if(disposed||!data||data.channel!==channel)return;
      if(data.type==='scene-hello'&&!initialized){
        initialized=true;clearTimeout(timeout);
        try{const bytes=await blob.arrayBuffer();if(disposed)return;const s=settings();
          link.port1.postMessage({...message('scene-init'),bytes,format:media.format,project:media.project||null,key:media.id,scripts:s.sceneScripts},[bytes]);scheduleTimeout();sync();
        }catch(err){fail(err.message);}
        return;
      }
      if(data.channel!==channel)return;
      if(data.type==='scene-ready'&&!ready){ready=true;clearTimeout(timeout);const width=Math.min(32768,Math.max(1,Number(data.width)||1)),height=Math.min(32768,Math.max(1,Number(data.height)||1));resize(width,height);frame.style.opacity='1';onReady({width,height});sync();}
      else if(data.type==='scene-error')fail(data.message||'场景渲染失败');
      else if(data.type==='scene-stats'&&ready)onStats({fps:Math.max(0,Math.min(240,Number(data.fps)||0)),running:!!data.running});
    }
    function dispose(){if(disposed)return;disposed=true;clearTimeout(timeout);try{link.port1.postMessage({type:'scene-dispose',channel});link.port1.close();}catch{}frame.remove();}
    frame.src=chrome.runtime.getURL('scene-render.html');stage.append(frame);timeout=setTimeout(()=>fail('隔离渲染页未连接，请重新加载扩展并刷新网页'),10000);
    return {resize,sync,dispose};
  }
  return {create};
})();
