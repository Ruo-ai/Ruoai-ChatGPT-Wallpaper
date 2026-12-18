'use strict';
// Shared configuration. Only appearance keys are migrated; existing media is untouched.
const Appearance = (() => {
  const defaults=Object.freeze({enabled:true,preset:'space',dim:35,fit:'desktop',media:null,zoom:100,posX:50,posY:50,loopMode:'smooth',fadeMs:650,pauseHidden:true,sceneFps:30,sceneScripts:false,layerMotion:true,renderSchema:4});
  const clamp=(n,a,b,d)=>Number.isFinite(Number(n))?Math.max(a,Math.min(b,Number(n))):d;
  const normalize=s=>({...defaults,...s,dim:clamp(s.dim,0,90,35),fit:['cover','contain'].includes(s.fit)?s.fit:'desktop',zoom:clamp(s.zoom,50,150,100),posX:clamp(s.posX,0,100,50),posY:clamp(s.posY,0,100,50),fadeMs:clamp(s.fadeMs,200,1500,650),loopMode:s.loopMode==='native'?'native':'smooth',pauseHidden:s.pauseHidden!==false,sceneFps:[15,30,60].includes(Number(s.sceneFps))?Number(s.sceneFps):30,sceneScripts:s.sceneScripts===true});
  async function read(){
    const stored=await chrome.storage.local.get(Object.keys(defaults));
    if(stored.preset&&!['space','tech','nature','custom'].includes(stored.preset)){
      stored.preset=stored.media&&!stored.media.previewOnly?'custom':'space';
      await chrome.storage.local.set({preset:stored.preset});
    }
    // Reset legacy crop once, preserving media and custom anchors.
    if(stored.renderSchema!==4){
      const patch={renderSchema:4,fit:'desktop',zoom:100};
      if(stored.posY==null||stored.posY===18)patch.posY=50;
      if(stored.renderSchema==null&&stored.dim===60)patch.dim=35;
      await chrome.storage.local.set(patch);Object.assign(stored,patch);
    }
    return normalize(stored);
  }
  // Limit overlap on very short clips so playback always has a normal section.
  const overlap=(duration,ms)=>Number.isFinite(duration)&&duration>0?Math.min(ms/1000,duration*.22):0;
  const ease=t=>{t=clamp(t,0,1,0);return t*t*(3-2*t);};
  function frameIndex(ends,t){let lo=0,hi=ends.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(t<ends[mid])hi=mid;else lo=mid+1;}return lo;}
  function frameBlend(ends,elapsed,fade){
    const duration=ends.at(-1); if(!duration)return {a:0,b:0,alpha:0};
    const overlapSec=overlap(duration,fade*1000),period=duration-overlapSec;
    const phase=((elapsed%period)+period)%period, t=phase+overlapSec;
    const a=frameIndex(ends,t);
    if(overlapSec<=0||t<duration-overlapSec)return {a,b:a,alpha:0};
    const head=t-(duration-overlapSec);
    return {a,b:frameIndex(ends,head),alpha:ease(head/overlapSec)};
  }
  return {defaults,normalize,read,clamp,overlap,ease,frameIndex,frameBlend};
})();
