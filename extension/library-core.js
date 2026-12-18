'use strict';
const LibraryCore=(()=>{
  const norm=s=>String(s||'').replace(/\\/g,'/').replace(/^\.\//,'');
  const safe=s=>!!s&&!s.startsWith('/')&&!s.includes(':')&&!s.includes('\0')&&!s.split('/').includes('..');
  const isPreview=p=>/(^|\/)(preview|thumb(nail)?|poster|cover)[._-]/i.test(p);
  const mime=f=>f?MediaStore.mime(f):'';
  async function scan(files){
    const all=new Map();
    for(const f of files){const path=norm(f.webkitRelativePath||f.name);if(safe(path))all.set(path,f);}
    const dirs=new Map(),out=[];
    const dir=p=>p.slice(0,p.lastIndexOf('/')+1);
    for(const [p,f] of all)if(/(^|\/)project\.json$/i.test(p))dirs.set(dir(p),{manifest:f,local:new Map()});
    function parent(p){let d=dir(p);while(!dirs.has(d)&&d)d=dir(d.slice(0,-1));return dirs.get(d);}
    for(const p of all.keys())if(!parent(p)&&/(^|\/)(scene\.json|index\.html?|[^/]+\.pkg)$/i.test(p))dirs.set(dir(p),{local:new Map()});
    for(const [p,f] of all){
      const group=parent(p);
      if(group)group.local.set(p.slice(dirFor(group,p).length),f);
      else if(mime(f)&&!isPreview(p))out.push({id:p,title:f.name,type:mime(f).split('/')[0],media:f});
      else if(/\.exe$/i.test(p))out.push({id:p,title:f.name,type:'application'});
    }
    function dirFor(g,p){let d=dir(p);while(d&&dirs.get(d)!==g)d=dir(d.slice(0,-1));return d;}
    for(const [base,{manifest,local}] of dirs){
      let j={};try{if(manifest?.size<=1048576)j=JSON.parse((await manifest.text()).replace(/^\uFEFF/,''))||{};}catch{}
      const paths=[...local.keys()],index=new Map(paths.map(p=>[p.toLowerCase(),p]));
      const lookup=s=>safe(norm(s))?index.get(norm(s).toLowerCase()):null;
      const previewPath=lookup(j.preview)||paths.find(p=>(p!==lookup(j.file)||/^preview[._-]/i.test(p))&&isPreview(p)&&mime(local.get(p)).startsWith('image/'));
      const preview=local.get(previewPath);
      const main=lookup(j.file),valid=p=>p&&p!==previewPath&&(!isPreview(p)||p===main&&p!==lookup(j.preview)&&!/^preview[._-]/i.test(p));
      const candidates=paths.filter(valid).sort((a,b)=>local.get(b).size-local.get(a).size);
      const first=re=>candidates.find(p=>re.test(p));
      const pkgPath=(/\.pkg$/i.test(main)?main:null)||lookup('scene.pkg')||first(/\.pkg$/i);
      const loose=(/\.json$/i.test(main)&&!/^project\.json$/i.test(main)?main:null)||lookup('scene.json')||lookup('gifscene.json');
      const web=(/\.html?$/i.test(main)?main:null)||lookup('index.html')||first(/\.html?$/i);
      const best=t=>candidates.find(p=>mime(local.get(p)).startsWith(t+'/'));
      let type=String(j.type||'').toLowerCase();
      if(type==='gif')type='image';if(type==='app')type='application';
      if(!['video','image','scene','web','application'].includes(type))type=main&&mime(local.get(main))&&valid(main)?mime(local.get(main)).split('/')[0]:pkgPath||loose?'scene':web?'web':first(/\.exe$/i)?'application':best('video')?'video':best('image')?'image':'unknown';
      const media=['image','video'].includes(type)?local.get(valid(main)&&mime(local.get(main)).startsWith(type+'/')?main:best(type))||null:null;
      const pkg=type==='scene'?local.get(pkgPath):null;
      const entry=type==='web'?web:type==='scene'&&!pkg?loose:null;
      const embedded=!media?local.get(best('video'))||null:null;
      const title=typeof j.title==='string'&&j.title.trim()?j.title.slice(0,200):base.split('/').filter(Boolean).pop()||'本地项目';
      const assets=entry?[...local].filter(([p])=>!/(^|\/)project\.json$|\.(exe|dll|bat|cmd|msi|ps1|lnk|pkg)$/i.test(p)&&p!==previewPath):[];
      out.push({id:base||title,title,type,media,pkg,preview,embedded,entry,assets,project:j});
    }
    return out.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'));
  }
  // Standard ZIP central directory, bounded expansion. No filesystem extraction.
  async function unzip(file){
    if(file.size>MediaStore.LIMIT)throw Error('ZIP 超过 200 MiB');
    const data=new Uint8Array(await file.arrayBuffer()),v=new DataView(data.buffer);
    const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
    let end=data.length-22;while(end>=Math.max(0,data.length-65557)&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==data.length))end--;
    if(end<Math.max(0,data.length-65557)||u16(end+10)>5000||u16(end+4))throw Error('不支持分卷、ZIP64 或超过 5000 项的压缩包');
    let p=u32(end+16),sum=0;const files=[],seen=new Set();
    const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n;});
    for(let i=0;i<u16(end+10);i++){
      if(u32(p)!==0x02014b50)throw Error('ZIP 目录损坏');
      const method=u16(p+10),size=u32(p+24),length=u32(p+20),offset=u32(p+42),n=u16(p+28),crc=u32(p+16);
      if(u16(p+8)&1)throw Error('请先解密 ZIP');
      const raw=data.subarray(p+46,p+46+n);let path;
      try{path=norm(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{path=norm(new TextDecoder('gb18030').decode(raw));}
      p+=46+n+u16(p+30)+u16(p+32);
      if(path.endsWith('/')||path.startsWith('__MACOSX/'))continue;
      if(!safe(path)||seen.has(path)||(sum+=size)>MediaStore.LIMIT||u32(offset)!==0x04034b50)throw Error('路径重复、文件异常或解压超过 200 MiB');
      seen.add(path);const start=offset+30+u16(offset+26)+u16(offset+28);
      if(![0,8].includes(method)||start+length>end)throw Error('请先解压此 ZIP 再选择文件夹');
      const src=file.slice(start,start+length),reader=(method?src.stream().pipeThrough(new DecompressionStream('deflate-raw')):src.stream()).getReader();
      let total=0,c=-1;const chunks=[];
      for(;;){const {value,done}=await reader.read();if(done)break;if((total+=value.length)>size){await reader.cancel();throw Error('解压大小异常');}
        for(let k=0;k<value.length;k++)c=table[(c^value[k])&255]^(c>>>8);chunks.push(value);}
      if(total!==size||((c^-1)>>>0)!==crc)throw Error('ZIP 校验失败');
      const f=new File(chunks,path.split('/').pop());Object.defineProperty(f,'webkitRelativePath',{value:path});files.push(f);
    }
    return files;
  }
  return {scan,unzip};
})();
