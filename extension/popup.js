'use strict';
const $ = id => document.getElementById(id);
const defaults = {...Appearance.defaults};
let state = {...defaults};let previewInfo=null;let runtime=null;
const status = (msg, error=false) => { $('status').textContent=msg; $('status').style.color=error?'#ff9f9f':''; };
function render() {
  updateCatalogSelection();
  state=Appearance.normalize(state);$('enabled').checked=state.enabled; $('dim').value=state.dim; $('dim-value').value=`${state.dim}%`; $('fit').value=state.fit;
  document.querySelectorAll('[data-preset]').forEach(b=>{ const active=state.preset===b.dataset.preset; b.classList.toggle('active',active); b.setAttribute('aria-pressed',String(active)); });
  $('file-info').textContent=state.media ? `${state.preset==='custom'?'使用中：':'已保存：'}${state.media.title||state.media.name}（${(state.media.size/1048576).toFixed(2)} MB）` : '图片、视频或 scene.pkg，最大 200 MB';
  const poster=state.preset==='custom'?state.media?.poster:'assets/'+state.preset+'.svg';const previewSrc=poster||'assets/space.svg';if($('preview').getAttribute('src')!==previewSrc)$('preview').src=previewSrc;
  $('preview').style.opacity=state.enabled?'1':'.42';
  for(const key of ['zoom','posX','posY','fadeMs']){$(key).value=state[key];$(key+'-value').value=key==='fadeMs'?(state[key]/1000).toFixed(2)+' 秒':state[key]+'%';}
  $('layerMotion').checked=state.layerMotion!==false;$('sceneFps').value=state.sceneFps;$('sceneScripts').checked=state.sceneScripts;
  $('loopMode').value=state.loopMode;$('pauseHidden').checked=state.pauseHidden;$('fade-row').hidden=state.loopMode==='native';
  const m=state.preset==='custom'?state.media:null,info=m?.width?m:previewInfo;
  $('retryScene').hidden=m?.kind!=='scene';
  $('preview').style.display=m?.kind==='scene'?'none':'';
  if(m?.kind==='scene'){
    $('resolution').textContent=m.format==='web'?'本地网页 · 隔离运行':m.format==='loose'?'原始场景目录 · WebWallGL': '原始场景 · scene.pkg';
    const live=runtime?.mediaId===m.id?runtime:null;
    $('scene-runtime').textContent=live?(live.status==='ready'?(live.mode==='layers'?'分层动态 · ':'实时渲染 · ')+live.width+' × '+live.height+(live.fps>0?' · '+Math.round(live.fps)+' FPS':''):live.status==='static'?'仅静态底图 '+live.width+' × '+live.height+'，动态失败：'+live.message:live.status==='error'?'渲染失败：'+live.message:'正在等待场景首帧…'):'等待 ChatGPT 加载场景。';
  }else{
    $('scene-runtime').textContent='';
    $('resolution').textContent=m?(m.previewOnly?'⚠ 创意工坊预览资源 · ':m.embeddedVideo?'场景内嵌视频替代 · ':'原始资源 · ')+(info?.width?info.width+' × '+info.height+(info.duration?' · '+info.duration.toFixed(1)+' 秒':'')+(Math.min(info.width,info.height)<720?' · 分辨率偏低，放大可能模糊':''):'等待识别原始分辨率'):'';
  }

}
async function save(patch, msg='已应用') {
  try { await chrome.storage.local.set(patch); Object.assign(state,patch); render(); status(msg); }
  catch(e) { status(`保存失败：${e.message}`,true); }
}
$('retryScene').onclick=async()=>{await chrome.storage.local.set({retryScene:crypto.randomUUID(),sceneRuntime:null});status('请切回 ChatGPT，等待首帧。');};
let timer;
$('enabled').addEventListener('change',e=>save({enabled:e.target.checked},e.target.checked?'壁纸已开启':'已恢复原版背景'));
document.querySelectorAll('[data-preset]').forEach(b=>b.addEventListener('click',()=>save({preset:b.dataset.preset,enabled:true})));
$('dim').addEventListener('input',e=>{const dim=Number(e.target.value); $('dim-value').value=`${dim}%`; clearTimeout(timer); timer=setTimeout(()=>save({dim}),65);});
$('dim').addEventListener('change',e=>{clearTimeout(timer);save({dim:Number(e.target.value)});});
$('fit').addEventListener('change',e=>save({fit:e.target.value}));
for(const key of ['zoom','posX','posY','fadeMs']){
  $(key).addEventListener('input',e=>{const value=Number(e.target.value);$(key+'-value').value=key==='fadeMs'?(value/1000).toFixed(2)+' 秒':value+'%';clearTimeout(timer);timer=setTimeout(()=>save({[key]:value}),65);});
  $(key).addEventListener('change',e=>{clearTimeout(timer);save({[key]:Number(e.target.value)});});
}
$('loopMode').addEventListener('change',e=>save({loopMode:e.target.value}));
$('pauseHidden').addEventListener('change',e=>save({pauseHidden:e.target.checked}));
$('sceneFps').addEventListener('change',e=>save({sceneFps:Number(e.target.value)}));
$('layerMotion').addEventListener('change',e=>save({layerMotion:e.target.checked}));
$('sceneScripts').addEventListener('change',e=>save({sceneScripts:e.target.checked}));
$('recommended').addEventListener('click',()=>save({dim:35,fit:'desktop',zoom:100,posX:50,posY:50,loopMode:'smooth',fadeMs:650,pauseHidden:true},'已应用推荐背景效果'));


$('off').addEventListener('click',()=>save({enabled:false},'已恢复原版背景；壁纸仍保留'));
$('reset').addEventListener('click',async()=>{clearTimeout(timer);try{await MediaStore.reset();state=await Appearance.read();render();status('已恢复默认，收藏壁纸仍保留');}catch(e){status(e.message,true);}});
let catalogToken=0,page=0,cachedItems=[];
function updateCatalogSelection(){document.querySelectorAll("[data-wallpaper-id]").forEach(b=>{const active=state.preset==="custom"&&state.media?.id===b.dataset.wallpaperId;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));});}
$("saved-prev").onclick=()=>{page--;drawCatalog();};$("saved-next").onclick=()=>{page++;drawCatalog();};
async function renderCatalog(){
 const token=++catalogToken;const items=await MediaStore.catalog();if(token!==catalogToken)return;
 cachedItems=items.sort((a,b)=>(b.uses||0)-(a.uses||0)||(b.lastUsed||0)-(a.lastUsed||0));drawCatalog();
}
function drawCatalog(){const items=cachedItems;const pages=Math.max(1,Math.ceil(items.length/6));page=Math.max(0,Math.min(page,pages-1));$("saved-pages").hidden=pages<=1;$("saved-page").textContent=`${page+1} / ${pages}`;$("saved-prev").disabled=page===0;$("saved-next").disabled=page===pages-1;const grid=$('saved-wallpapers');grid.replaceChildren();$('saved-count').textContent=`（${items.length}）`;$('saved-empty').hidden=items.length>0;
 for(const m of items.slice(page*6,page*6+6)){const card=document.createElement('div');card.className='saved-card';const pick=document.createElement('button');pick.type='button';pick.dataset.wallpaperId=m.id;pick.classList.toggle('active',state.preset==='custom'&&state.media?.id===m.id);pick.setAttribute('aria-pressed',String(pick.classList.contains('active')));
 if(/^data:image\/(jpeg|png|webp);base64,/.test(m.poster||'')){const img=document.createElement('img');img.src=m.poster;img.alt='';pick.append(img);}else{const tile=document.createElement('span');tile.className='saved-placeholder';tile.textContent=m.kind==='scene'?'Scene 动态场景':m.kind==='video'?'视频':'图片';pick.append(tile);}
 const name=document.createElement('span');name.className='saved-name';name.textContent=m.title||m.name;pick.title=name.textContent;pick.append(name);pick.onclick=async()=>{try{await MediaStore.select(m.id);state=await Appearance.read();render();status('已切换壁纸');}catch(e){status(e.message,true);}};
 const del=document.createElement('button');del.type='button';del.className='saved-delete';del.textContent='×';del.title='删除 '+name.textContent;del.setAttribute('aria-label',del.title);del.onclick=async()=>{if(!confirm('删除此本地壁纸？'))return;try{await MediaStore.forget(m.id);state=await Appearance.read();render();status('已删除壁纸');}catch(e){status(e.message,true);}};card.append(pick,del);grid.append(card);}
}
$('library').addEventListener('click',()=>chrome.tabs.create({url:chrome.runtime.getURL('library.html')}));
$('file').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;if(/^(preview|thumbnail|poster)[._-]/i.test(file.name)&&!confirm('这个文件可能是缩略图。推荐取消后从壁纸库选择完整目录或 ZIP。仍要直接使用吗？')){e.target.value='';return;}e.target.value='';e.target.disabled=true;
  status('正在检查本地文件…');
  try{const progress=p=>status(`正在保存 ${Math.round(p*100)}%`);if(/\.pkg$/i.test(file.name))await MediaStore.saveScene(file,null,null,{},progress);else await MediaStore.save(file,{},progress);state=await Appearance.read();render();status('自定义壁纸已应用');}catch(err){status(`无法加载：${err.message}`,true);}finally{e.target.disabled=false;}
});
chrome.storage.onChanged.addListener((changes,area)=>{if(area!=='local')return;if(changes.savedWallpapers||changes.media)renderCatalog().catch(e=>status(e.message,true));if(!changes.sceneRuntime&&!Object.keys(defaults).some(k=>k in changes))return;if(changes.sceneRuntime)runtime=changes.sceneRuntime.newValue;for(const k of Object.keys(defaults))if(k in changes){state[k]=changes[k].newValue??defaults[k];if(k==='media')previewInfo=null;}render();});
Appearance.read().then(s=>{state=s;render();renderCatalog().catch(e=>status(e.message,true));}).catch(e=>status(e.message,true));

chrome.storage.local.get({sceneRuntime:null}).then(s=>{runtime=s.sceneRuntime;render();});
