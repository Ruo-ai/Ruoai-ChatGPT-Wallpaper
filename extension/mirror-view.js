'use strict';
(()=>{
 if(preview||typeof BroadcastChannel==='undefined')return;
 const ch=new BroadcastChannel('ruoai-local-wallpaper-stream'),client=crypto.randomUUID();
 const output=document.createElement('canvas');output.className='surface';output.style.zIndex='6';$('stage').append(output);
 const ctx=output.getContext('2d',{alpha:false});
 let active='',timer;
 function stop(){clearTimeout(timer);active='';show(output,false);output.width=output.height=1;mirrorActive=false;engine?.sync();}
 ch.onmessage=({data:d})=>{
   if(document.hidden||!state.enabled){d.image?.close();if(active)stop();return;}
   if(d.type==='ping'){if(!active||active===d.id)ch.postMessage({hello:client,id:d.id});return;}
   if(d.type==='end'&&active===d.id){stop();return;}
   if(d.type!=='frame'||!(d.image instanceof ImageBitmap))return;
   const b=d.image;
   try{
     if(active&&active!==d.id)return;
     if(!active){active=d.id;mirrorActive=true;engine?.sync();}
     if(output.width!==b.width||output.height!==b.height){output.width=b.width;output.height=b.height;}
     output.style.objectFit=state.fit==='contain'?'contain':'cover';
     output.style.objectPosition=state.posX+'% '+state.posY+'%';
     output.style.transformOrigin=output.style.objectPosition;output.style.transform='scale('+state.zoom/100+')';
     ctx.drawImage(b,0,0);show(output,true);clearTimeout(timer);timer=setTimeout(stop,4000);
   }finally{b.close();}
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
 window.addEventListener('pagehide',()=>{ch.close();stop();});
})();
