'use strict';
const ProjectRender=(()=>{
  function unpack(bytes){
    const n=new DataView(bytes).getUint32(0,true);
    if(n>2000000)throw Error('资源表过大');
    const {entry,list}=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,n)));
    const files=new Map(),names=new Map();
    for(const [path,offset,size] of list){
      if(path.split('/').includes('..')||offset<0||size<0)throw Error('项目路径错误');
      files.set(path,new Uint8Array(bytes,4+n+offset,size));names.set(path.toLowerCase(),path);
    }
    if(!files.has(entry))throw Error('未找到入口文件');
    return {entry,files,get:p=>files.get(names.get(p.replace(/\\/g,'/').replace(/^\.\//,'').toLowerCase()))};
  }
  function scene(dir,project,key){
    return {key,project:async()=>({...project,type:'scene',file:dir.entry}),
      scenePkg:async()=>{throw Error('未找到场景目录')},
      sceneDir:async()=>({entry:dir.entry,read:async name=>dir.get(name)||null})};
  }
  async function web(dir,host,project){
    const cache=new Map(),urls=[],decoder=new TextDecoder();
    function url(parts,type){
      if(type!=='text/html'){
        const bytes=typeof parts[0]==='string'?new TextEncoder().encode(parts[0]):parts[0];
        let encoded='';for(let i=0;i<bytes.length;i+=24576)encoded+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
        return 'data:'+type+';base64,'+encoded;
      }
      const u=URL.createObjectURL(new Blob(parts,{type}));urls.push(u);return u;}
    const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',svg:'image/svg+xml',avif:'image/avif',woff:'font/woff',woff2:'font/woff2',mp4:'video/mp4',webm:'video/webm',json:'application/json',js:'text/javascript',mjs:'text/javascript',css:'text/css'};
    function resolve(raw,base){
      if(!raw||raw.startsWith('#')||/^data:image\//i.test(raw))return raw;
      try{const u=new URL(raw,new URL(base,'https://local.invalid/'));if(u.origin!=='https://local.invalid')return '';
        const path=decodeURIComponent(u.pathname.slice(1));if(cache.has(path))return cache.get(path);
        const bytes=dir.get(path);if(!bytes)return '';
        cache.set(path,'');const ext=path.split('.').pop().toLowerCase();
        const result=url([ext==='css'?css(decoder.decode(bytes),path):bytes],types[ext]||'application/octet-stream');
        cache.set(path,result);return result;
      }catch{return '';}
    }
    function css(s,base){return s.replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi,(_,p)=>'url("'+resolve(p.trim(),base)+'")');}
    const doc=new DOMParser().parseFromString(decoder.decode(dir.get(dir.entry)),'text/html');
    doc.querySelectorAll('base,meta[http-equiv],iframe,object,embed,audio,link:not([rel=stylesheet])').forEach(e=>e.remove());
    for(const el of doc.querySelectorAll('*')){
      for(const a of [...el.attributes])if(/^on|^srcset$|^integrity$|^autofocus$/i.test(a.name))el.removeAttribute(a.name);
      if(el.tagName==='SCRIPT'&&!el.hasAttribute('src')&&(!el.type||/javascript|module/i.test(el.type))){
        el.src=url([el.textContent],'text/javascript');el.textContent='';
      }else for(const a of ['src','href','poster'])if(el.hasAttribute(a)){
        const u=resolve(el.getAttribute(a),dir.entry);if(u)el.setAttribute(a,u);else el.removeAttribute(a);
      }
      if(el.hasAttribute('style'))el.setAttribute('style',css(el.getAttribute('style'),dir.entry));
      if(el.tagName==='STYLE')el.textContent=css(el.textContent,dir.entry);
      if(el.tagName==='VIDEO'){el.setAttribute('muted','');el.removeAttribute('controls');}
    }
    const props=JSON.stringify(project?.general?.properties||{});
    const init=doc.createElement('script');
    init.src=url([String.raw`(()=>{
      const properties=${props};
      const quiet=()=>document.querySelectorAll('video,audio').forEach(v=>{v.muted=true;v.volume=0});
      document.addEventListener('play',quiet,true);
      window.wallpaperRegisterAudioListener=()=>{};
      window.addEventListener('load',()=>{quiet();window.wallpaperPropertyListener?.applyUserProperties?.(properties)});
      window.addEventListener('message',e=>{if(e.source!==parent||e.data?.kind!=='pause')return;
        const pause=e.data.value;document.getAnimations().forEach(a=>pause?a.pause():a.play());
        document.querySelectorAll('video').forEach(v=>pause?v.pause():v.play().catch(()=>{}));
        window.wallpaperPropertyListener?.setPaused?.(pause);});
    })()`],'text/javascript');doc.head.prepend(init);
    const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';policy.content="default-src 'none'; script-src data:; style-src data: 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src data: blob:; frame-src 'none'; form-action 'none'; base-uri 'none'";doc.head.prepend(policy);
    const frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts');frame.allow="camera 'none'; microphone 'none'; geolocation 'none'; display-capture 'none'; autoplay 'none'";
    frame.style.cssText='width:100%;height:100%;border:none;display:block';
    const loaded=new Promise((ok,fail)=>{frame.onload=ok;frame.onerror=()=>fail(Error('本地网页加载失败'));});
    frame.src=url(['<!doctype html>',doc.documentElement.outerHTML],'text/html');host.append(frame);await loaded;
    let paused=false;
    const toggle=value=>{paused=value;frame.contentWindow.postMessage({kind:'pause',value},'*');};
    return {info:{width:innerWidth,height:innerHeight},get stats(){return {fps:0,running:!paused}},setFps(){},setFit(){},pause(){toggle(true)},resume(){toggle(false)},destroy(){frame.remove();urls.forEach(u=>URL.revokeObjectURL(u));}};
  }
  return {unpack,scene,web};
})();
