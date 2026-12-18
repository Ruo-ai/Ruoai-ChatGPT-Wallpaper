'use strict';
(()=>{
  const start=document.getElementById('mirror'),stop=document.getElementById('stop'),note=document.getElementById('mirrorStatus');
  let finish=null;
  start.onclick=async()=>{
    if(finish)return;
    start.disabled=true;
    let stream;
    try{
      stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'window',frameRate:{ideal:24,max:30}},audio:false,monitorTypeSurfaces:'exclude',selfBrowserSurface:'exclude',surfaceSwitching:'exclude'});
      const track=stream.getVideoTracks()[0];
      if(track.getSettings().displaySurface!=='window')throw Error('请只选择壁纸应用窗口，不共享整个屏幕或浏览器标签页。');
      const channel=new BroadcastChannel('ruoai-local-wallpaper-stream'),id=crypto.randomUUID();
      const v=document.createElement('video');v.muted=true;v.srcObject=stream;await v.play();
      let running=true,watchers=0,last=0,handle=0;
      const clients=new Map();
      channel.onmessage=({data})=>{if(data?.hello&&data.id===id)clients.set(data.hello,Date.now());};
      const ping=()=>{channel.postMessage({id,type:'ping'});for(const [k,t] of clients)if(Date.now()-t>3200)clients.delete(k);watchers=clients.size;note.textContent=watchers?'正在共享到 '+watchers+' 个可见壁纸页面。保持本标签页打开。':'等待 ChatGPT 页面连接。请切换至已启用壁纸的 ChatGPT 标签页。';};
      const timer=setInterval(ping,1000);ping();
      const send=async now=>{
        if(!running)return;
        if(watchers&&now-last>=40){
          last=now;
          try{const image=await createImageBitmap(v);try{if(running)channel.postMessage({type:'frame',id,image});}finally{image.close();}}catch{if(running)finish('浏览器不支持窗口帧传输');}
        }
        if(running)handle=v.requestVideoFrameCallback(send);
      };
      finish=(msg='已停止共享，恢复之前的壁纸。')=>{
        if(!running)return;running=false;clearInterval(timer);v.cancelVideoFrameCallback?.(handle);
        channel.postMessage({type:'end',id});channel.close();stream.getTracks().forEach(t=>t.stop());v.srcObject=null;
        stop.hidden=true;start.disabled=false;finish=null;note.textContent=msg;
      };
      stop.hidden=false;track.onended=()=>finish?.();handle=v.requestVideoFrameCallback(send);
    }catch(e){finish?.();stream?.getTracks().forEach(t=>t.stop());note.textContent=e.message;start.disabled=false;}
  };
  stop.onclick=()=>finish?.();addEventListener('pagehide',()=>finish?.());
})();
