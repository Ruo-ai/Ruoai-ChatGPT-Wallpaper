'use strict';
const $=id=>document.getElementById(id),labels={video:'视频',image:'图片',scene:'场景（Scene）',web:'网页（Web）',application:'应用程序',unknown:'未知类型'};
let savedItems=[];const savedFor=(e,mode)=>savedItems.find(m=>m.libraryId===e.id&&m.title===e.title&&(!mode||m.libraryMode===mode));
async function refreshSaved(){savedItems=await MediaStore.catalog();render();}
let entries=[],urls=[],busy=false,scanToken=0;
let active=null,modeKey='',watch=0;
function inline(msg,error=false){
  if(!active)return;
  active.result={msg,error,mode:modeKey};
  const el=active.note;
  if(el){el.textContent=msg;el.hidden=false;el.classList.toggle('failed',error)}
}
const status=(msg,error=false)=>{$('status').textContent=msg;$('status').style.color=error?'#ffacac':'';};
let tracking=null;
function report(msg,error=false){status(msg,error);inline(msg,error)}
function waitForPage(id){
  clearTimeout(watch);
  watch=setTimeout(async()=>{
    const r=(await chrome.storage.local.get('sceneRuntime')).sceneRuntime;
    if(tracking?.id!==id)return;
    if(r?.mediaId!==id)report('尚未收到渲染器响应。请切到 ChatGPT 标签页并刷新，检查扩展是否已启用。',true);
    else if(r.status==='loading')report('仍在加载 · '+(r.stage||'等待首帧')+'。若持续无响应，请刷新 ChatGPT。',true);
  },15000);
}

function showRuntime(r){
  if(!tracking)return;
  const label=tracking.title||tracking.name;
  if(!r||r.mediaId!==tracking.id){report(label+' · 已保存，请切回 ChatGPT 等待首帧，尚未确认播放。');return;}
  if(r.status!=='loading')clearTimeout(watch);
  const size=r.width?r.width+' × '+r.height:'';
  if(r.status==='ready'&&r.running===false&&r.fps===0&&tracking.format!=='web')report(label+' · 已显示首帧，渲染器暂停或没有输出新帧（0 FPS）',true);
  else if(r.status==='ready')report(label+' · '+(tracking.format==='web'?'网页已加载':r.mode==='layers'?'分层动态 · 首帧已显示':'原始场景首帧已显示')+' · '+size+(r.fps>0?' · '+Math.round(r.fps)+' FPS':''));
  else if(r.status==='static')report(label+' · 仅静态底图 '+size+'，动态渲染失败：'+r.message,true);
  else if(r.status==='error')report(label+' · 场景失败：'+r.message,true);
  else report(label+' · 正在加载，等待首帧 · '+(r.stage||'读取原始文件')+(r.base?'（已提取原始底图）':''));
}
chrome.storage.onChanged.addListener((c,area)=>{if(area==='local'&&c.sceneRuntime&&c.sceneRuntime.newValue?.mediaId===tracking?.id)showRuntime(c.sceneRuntime.newValue);});
function clearURLs(){for(const url of urls)URL.revokeObjectURL(url);urls=[];}
async function apply(e,file,mode,downloadOnly=false){
  if(busy)return;
  if(!downloadOnly&&mode==='preview'&&!confirm('只能使用低清预览，可能裁切、静止或循环跳转。仍要使用吗？'))return;
  clearTimeout(watch);tracking=null;
  if(active)delete active.result;
  active=e;modeKey=mode;e.result={mode,msg:'正在读取资源…'};
  busy=true;$('folder').disabled=true;render();status('正在验证原始资源…');
  try{
    const details={downloadOnly,source:'wallpaper-engine',title:e.title,libraryId:e.id,libraryMode:mode,previewOnly:mode==='preview',embeddedVideo:mode==='embedded'};const progress=p=>status('正在保存 '+Math.round(p*100)+'%');const saved=mode==='project'?await MediaStore.saveProject(e,details,progress):mode==='scene'?await MediaStore.saveScene(file,e.project,e.preview,details,progress):await MediaStore.save(file,details,progress);
    if(downloadOnly){report('已下载到我的壁纸：'+e.title+'，当前壁纸不变。');}else if(saved.kind==='scene'){
      tracking=saved;waitForPage(saved.id);showRuntime((await chrome.storage.local.get('sceneRuntime')).sceneRuntime);
    }else{tracking=null;report('已保存 '+e.title+' · '+saved.width+' × '+saved.height+(mode==='preview'?'（仅预览资源）':'')+'，请返回 ChatGPT 查看。');}
  }catch(err){report('应用失败：'+err.message,true);}
  finally{busy=false;$('folder').disabled=false;await refreshSaved();}
}
async function restore(){
  const {media,sceneRuntime,preset}=await chrome.storage.local.get(['media','sceneRuntime','preset']);
  if(busy||preset!=='custom'||media?.kind!=='scene'||!media.libraryId)return;
  const e=entries.find(x=>x.id===media.libraryId&&x.title===media.title);
  if(e){tracking=media;active=e;modeKey=media.libraryMode;showRuntime(sceneRuntime);render()}
}
function render(){
  clearURLs();const grid=$('grid');grid.replaceChildren();const q=$('search').value.trim().toLowerCase(),filter=$('filter').value;
  const downloadFilter=$('downloadFilter').value;
  const found=entries.filter(e=>(downloadFilter==='all'||(downloadFilter==='yes')===!!savedFor(e))&&(e.title+' '+e.id).toLowerCase().includes(q)&&(filter==='all'||(filter==='direct'?!!(e.media||e.embedded||e.pkg||e.entry):filter==='preview'?!!e.preview:e.type===filter)));
  $('count').textContent=found.length+' / '+entries.length+' 项';
  for(const e of found){
    const tile=document.createElement('article');tile.className='tile';const thumb=document.createElement('div');thumb.className='thumb';
    const imgFile=e.preview||(e.media&&MediaStore.mime(e.media).startsWith('image/')?e.media:null);
    const info=document.createElement('div');info.className='info';const title=document.createElement('h2');title.textContent=e.title;
    const meta=document.createElement('div');meta.className='meta';meta.textContent=labels[e.type]+' · '+(e.entry?(e.type==='web'?'本地网页 · 隔离运行':'场景目录 · 原始工程'):e.type==='application'?'请先在电脑运行，再选择应用窗口':e.pkg?'原始 Scene 实时渲染':e.media?'原始资源':e.embedded?'独立视频替代':e.preview?'仅预览资源':'暂无兼容资源');
    const dims=document.createElement('div');dims.className='meta';
    if(imgFile&&imgFile.size<=20*1024*1024){const img=document.createElement('img');img.alt='';img.loading='lazy';
      const url=URL.createObjectURL(imgFile.slice(0,imgFile.size,MediaStore.mime(imgFile)));urls.push(url);img.src=url;
      img.onload=()=>{dims.textContent=(e.preview?'预览图：':'原图：')+img.naturalWidth+' × '+img.naturalHeight+(Math.min(img.naturalWidth,img.naturalHeight)<720?' · 低分辨率':'');};
      img.onerror=()=>{thumb.replaceChildren(document.createTextNode('预览不可用'));};thumb.append(img);
    }else thumb.textContent=labels[e.type]||'壁纸';
    info.append(title,meta,dims);
    function note(mode){
      if(e.result?.mode!==mode)return;
      const n=document.createElement('div');e.note=n;n.className='render-note';n.setAttribute('role','status');
      n.classList.toggle('failed',!!e.result.error);n.textContent=e.result.msg;info.append(n);
    }
    function download(file,mode){const b=document.createElement("button");const exists=savedFor(e,mode);b.className="download-action";b.textContent=exists?"✓ 已下载":"↓ 下载到我的壁纸";b.disabled=busy||!!exists||(file&&file.size>MediaStore.LIMIT);b.onclick=()=>apply(e,file,mode,true);info.append(b);}
    function add(file,mode,text){
      if(!file)return;
      const btn=document.createElement('button');btn.disabled=busy||file.size>MediaStore.LIMIT;btn.textContent=file.size>MediaStore.LIMIT?'超过 200 MB':text+' · '+(file.size/1048576).toFixed(1)+' MB';
      btn.addEventListener('click',()=>apply(e,file,mode));info.append(btn);download(file,mode);note(mode);
    }
    if(e.entry){
      const b=document.createElement('button');b.disabled=busy;
      b.textContent=e.type==='web'?'运行可信本地网页':'渲染原始场景目录';
      b.onclick=()=>{if(e.type!=='web'||confirm('该项目会在隔离页面运行本地 JavaScript。请仅运行可信来源的网页。继续吗？'))apply(e,null,'project');};info.append(b);download(null,'project');note('project');
    }
    if(e.type==='application'){const b=document.createElement('button');b.textContent='选择已运行的应用窗口';b.onclick=()=>document.getElementById('mirror').click();info.append(b);}
    add(e.pkg,'scene','实时渲染原始场景');
    add(e.media,'original','应用原始壁纸');
    add(e.embedded,'embedded','使用独立视频（替代）');
    if(!e.media&&!e.pkg&&!e.entry)add(e.preview,'preview','使用预览图（低画质可能）');
    if(!e.media&&!e.preview&&!e.embedded&&!e.pkg&&!e.entry&&e.type!=='application'){const b=document.createElement('button');b.textContent='暂无可用资源';b.disabled=true;info.append(b);}
    tile.append(thumb,info);grid.append(tile);
  }
}
$('folder').addEventListener('change',async e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(!files.length)return;const token=++scanToken;
  status('正在扫描 '+files.length+' 个文件…');try{const result=await LibraryCore.scan(files);if(token!==scanToken)return;entries=result;render();restore();status(entries.length?'找到 '+entries.length+' 项壁纸，其中 '+entries.filter(e=>e.media||e.embedded||e.pkg||e.entry).length+' 项有可播放的原始资源或视频替代。':'没有找到可识别壁纸，请确认目录。');}catch(err){if(token===scanToken)status('扫描失败：'+err.message,true);}
});
$('search').addEventListener('input',render);$('filter').addEventListener('change',render);window.addEventListener('pagehide',clearURLs);

$('zip').onchange=async ev=>{
  const file=ev.target.files[0];ev.target.value='';if(!file||busy)return;
  const token=++scanToken;status('正在本地解压…');
  try{const list=await LibraryCore.scan(await LibraryCore.unzip(file));if(token!==scanToken)return;
    entries=list;$('filter').value='all';$('search').value='';render();restore();status(list.length?'找到 '+list.length+' 项，请选择要应用的原始项目。':'没有找到可识别项目');
  }catch(err){status('ZIP 读取失败：'+err.message,true);}
};

$("downloadFilter").addEventListener("change",render);chrome.storage.onChanged.addListener((c,a)=>{if(a==="local"&&(c.savedWallpapers||c.media)&&!busy)refreshSaved().catch(e=>status(e.message,true));});refreshSaved().catch(e=>status(e.message,true));
