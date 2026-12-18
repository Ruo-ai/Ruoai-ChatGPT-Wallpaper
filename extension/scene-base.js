'use strict';
// Only decode a full-size background from the scene itself. Avoid mask/atlas guesses.
const SceneBase=(()=>{
  async function extract(blob){
    const bytes=new Uint8Array(await blob.slice(0,4194304).arrayBuffer());
    const v=new DataView(bytes.buffer),decoder=new TextDecoder();let p=0;
    function num(){const n=v.getUint32(p,true);p+=4;return n;}
    function str(){const n=num();if(n>4096||p+n>bytes.length)throw Error('Invalid table');const s=decoder.decode(bytes.subarray(p,p+n));p+=n;return s;}
    if(!/^PKGV\d{4}$/.test(str()))return null;
    const count=num(),rows=[];if(count>60000)return null;
    for(let i=0;i<count;i++)rows.push({name:str(),offset:num(),size:num()});
    const file=r=>blob.slice(p+r.offset,p+r.offset+r.size);
    const scene=rows.find(r=>/^(scenes\/)?(gif)?scene\.json$/i.test(r.name));
    if(!scene||scene.size>8388608)return null;
    const project=JSON.parse((await file(scene).text()).replace(/^\uFEFF/,''));
    const proj=project.general?.orthogonalprojection;
    const w=Number(proj?.width),h=Number(proj?.height);
    if(!w||!h||w*h>35000000)return null;
    const candidates=rows.filter(r=>/\.tex$/i.test(r.name)&&!/(mask|noise|normalmap|sprite|particle|distortion|depth)/i.test(r.name)&&r.size>100).sort((a,b)=>b.size-a.size);
    for(const row of candidates.slice(0,16)){
      const tex=file(row),head=new Uint8Array(await tex.slice(0,256).arrayBuffer());
      if(!decoder.decode(head.subarray(0,8)).startsWith('TEXV'))continue;
      const dv=new DataView(head.buffer);
      for(let i=58;i+5<head.length;i++){
        const jpeg=head[i]===255&&head[i+1]===216&&head[i+2]===255;
        const png=head[i]===137&&head[i+1]===80&&head[i+2]===78&&head[i+3]===71;
        if(!jpeg&&!png)continue;
        const len=dv.getUint32(i-4,true);
        if(len<64||i+len>tex.size||dv.getUint32(i-20,true)!==w||dv.getUint32(i-16,true)!==h)continue;
        const image=tex.slice(i,i+len,jpeg?'image/jpeg':'image/png');
        try{const bmp=await createImageBitmap(image);const valid=bmp.width===w&&bmp.height===h;bmp.close();if(valid)return {image,width:w,height:h};}catch{}
      }
    }
    return null;
  }
  return {extract};
})();
