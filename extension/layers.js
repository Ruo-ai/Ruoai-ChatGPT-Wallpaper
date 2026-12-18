'use strict';
// Data only. Interpret flat image stacks with painted motion masks. No scene code.
const Layers=(()=>{
  function unpack(src,n){
    let p=0,q=0;const dst=new Uint8Array(n);
    const check=b=>{if(!b)throw Error('遮罩 LZ4 数据不完整')};
    function length(v){if(v===15){let a;do{check(p<src.length);a=src[p++];v+=a}while(a===255)}return v}
    while(p<src.length){
      const t=src[p++],a=length(t>>4);check(q+a<=n&&p+a<=src.length);
      dst.set(src.subarray(p,p+a),q);p+=a;q+=a;if(p===src.length)break;
      check(p+2<=src.length);const d=src[p++]|(src[p++]<<8),b=4+length(t&15);
      check(d>0&&d<=q&&q+b<=n);
      for(let i=0;i<b;i++,q++)dst[q]=dst[q-d];
    }
    check(q===n);return dst;
  }
  async function mask(blob){
    const buf=await blob.arrayBuffer(),v=new DataView(buf),u=i=>v.getUint32(i,true);
    const channels=({9:1,8:2})[u(18)],k=({51:67,52:71})[v.getUint8(53)];
    if(!channels||!k)throw Error('不支持的遮罩编码');
    const w=u(k),h=u(k+4),n=w*h*channels,data=new Uint8Array(buf,k+20,u(k+16));
    if(!n||n>16777216||n!==(u(k+8)?u(k+12):data.length))throw Error('遮罩大小异常');
    return {w,h,channels,data:u(k+8)?unpack(data,n):data};
  }
  const vec=s=>String(s).trim().split(/\s+/).map(Number);
  async function open(blob,target,valid,still=false){
    const head=await blob.slice(0,4194304).arrayBuffer(),dv=new DataView(head),dec=new TextDecoder();
    let p=0;
    function num(){p+=4;return dv.getUint32(p-4,true)}
    function str(){const n=num();if(n>4096)throw Error('场景路径过长');p+=n;return dec.decode(new Uint8Array(head,p-n,n))}
    if(!/^PKGV\d{4}$/.test(str()))return;
    const count=num(),map=new Map();if(count>60000)return;
    for(let i=0;i<count;i++)map.set(str().toLowerCase(),[num(),num()]);
    function file(path){const r=map.get(path.toLowerCase());if(!r||p+r[0]+r[1]>blob.size)throw Error('资源缺失 '+path);return blob.slice(p+r[0],p+r[0]+r[1])}
    async function json(path){const b=file(path);if(b.size>8388608)throw Error('场景描述过大');return JSON.parse((await b.text()).replace(/^\uFEFF/,''))}
    if(!map.has('scene.json'))return;
    const scene=await json('scene.json'),{width:W,height:H}=scene.general?.orthogonalprojection||{};
    if(!(W>0&&H>0&&W<=16384&&H<=16384&&W*H<=35000000))return;
    const objects=scene.objects.filter(a=>a.visible!==false&&a.image!=='models/util/composelayer.json');
    if(objects.length<2||objects.length>5||objects.some(a=>!a.image||a.parent||a.angles||a.scale||a.alpha!=null||a.color))return;
    const supported=e=>e.visible!==false&&/^effects\/(waterwaves|waterripple|shake|waterflow)\//.test(e.file)&&e.passes?.[0]?.textures?.[1];
    if(!still&&!objects.some(a=>a.effects?.some(supported)))return;
    const scale=Math.min(1,Math.max(innerWidth/W,innerHeight/H)*devicePixelRatio,Math.sqrt(17000000/(objects.length*W*H)));
    const w=Math.round(W*scale),h=Math.round(H*scale);
    const temp=document.createElement('canvas');temp.width=w;temp.height=h;
    const ctx=temp.getContext('2d',{willReadFrequently:true}),layers=[];
    let total=0;
    for(const a of objects){
      if(!valid())return;
      const [x,y]=vec(a.origin),[width,height]=vec(a.size),left=x-width/2,top=H-y-height/2;
      if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return;
      if(!layers.length&&(left>1||top>1||left+width<W-1||top+height<H-1))return;
      const model=await json(a.image),mat=await json(model.material),pass=mat.passes[0];
      if(!/^genericimage/.test(pass.shader))return;
      const tex=file('materials/'+pass.textures[0]+'.tex'),v=new DataView(await tex.slice(0,128).arrayBuffer());
      const start=v.getUint8(53)===52?91:87,n=v.getUint32(start-4,true);
      if(n+start>tex.size||v.getUint32(start)!==0x89504e47||v.getUint32(start+16)*v.getUint32(start+20)>35000000)return;
      const bmp=await createImageBitmap(tex.slice(start,start+n,'image/png'));
      if(!still)ctx.clearRect(0,0,w,h);ctx.drawImage(bmp,left*w/W,top*h/H,width*w/W,height*h/H);bmp.close();
      if(still){layers.push(null);continue}
      const base=ctx.getImageData(0,0,w,h),fx=[];
      for(const e of (a.effects||[]).filter(supported)){
        if(++total>20||!valid())return;
        const pass=e.passes[0],m=await mask(file('materials/'+pass.textures[1]+'.tex'));
        const c=pass.constantshadervalues||{},dir=Number(c.direction??c.scrolldirection??0);
        const [bx,by]=c.bounds?vec(c.bounds):[Math.cos(dir),Math.sin(dir)];
        const speed=Number(c.speed??c.animationspeed*12),amp=Math.min(.24,Number(c.strength??c.ripplestrength))*h*.046;
        const freq=Math.max(12,Number(c.scale||30)),flow=e.file.includes('waterflow');
        if(![speed,bx,by,amp,freq].every(Number.isFinite))return;
        for(let j=0;j<=h+7;j+=8)for(let i=0;i<=w+7;i+=8){
          const u=(i*W/w-left)/width,v=(j*H/h-top)/height;
          if(u<0||u>=1||v<0||v>=1)continue;
          const k=(Math.floor(v*m.h)*m.w+Math.floor(u*m.w))*m.channels;
          const a=m.channels===1?m.data[k]/255:(m.data[k]-127.5)/127.5,b=m.channels===1?a:(m.data[k+1]-127.5)/127.5;
          if(Math.abs(a)+Math.abs(b)<.025)continue;
          fx.push((j/8)*(Math.ceil(w/8)+1)+i/8,amp*a*(flow?1:bx),amp*b*(flow?1:by),speed*(flow?14:1),freq*(u*.83+v*.47)+Math.sin(v*17));
        }
      }
      layers.push({base,fx:new Float32Array(fx)});
    }
    if(still&&valid()){
      const image=await new Promise(resolve=>temp.toBlob(resolve,'image/png'));
      return image?{image,width:W,height:H}:null;
    }
    if(!valid()||!layers.some(l=>l.fx.length))return;
    return player(target,temp,layers,W,H);
  }
  function player(target,temp,layers,width,height){
    const {width:w,height:h}=temp,n=Math.ceil(w/8)+1;
    const dx=new Float32Array(n*(Math.ceil(h/8)+1)),dy=new Float32Array(dx.length);
    const ctx=temp.getContext('2d'),out=target.getContext('2d');
    target.width=w;target.height=h;
    for(const l of layers){
      l.buffer=new ImageData(l.base.data.slice(),w,h);
      l.src=new Uint32Array(l.base.data.buffer);l.dst=new Uint32Array(l.buffer.data.buffer);
    }
    const mix=(a,b,f)=>((((a&16711935)*(256-f)+(b&16711935)*f)>>>8)&16711935)|((((a>>>8&16711935)*(256-f)+(b>>>8&16711935)*f))&0xff00ff00);
    function draw(time){
      for(const {fx,buffer,src,dst} of layers){
        dx.fill(0);dy.fill(0);
        for(let i=0;i<fx.length;i+=5){
          const v=Math.sin(time*fx[i+3]+fx[i+4]);
          dx[fx[i]]+=v*fx[i+1];dy[fx[i]]+=v*fx[i+2];
        }
        dst.set(src);
        // Interpolate masked displacements; always sample the unmodified pixels.
        for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){
          const k=y/8*n+x/8;
          if(!(dx[k]||dx[k+1]||dx[k+n]||dx[k+n+1]||dy[k]||dy[k+1]||dy[k+n]||dy[k+n+1]))continue;
          for(let j=y;j<Math.min(y+8,h);j++){
            const f=(j-y)/8;
            let a=dx[k]*(1-f)+dx[k+n]*f,b=dy[k]*(1-f)+dy[k+n]*f;
            const da=(dx[k+1]*(1-f)+dx[k+n+1]*f-a)/8,db=(dy[k+1]*(1-f)+dy[k+n+1]*f-b)/8;
            for(let i=x;i<Math.min(w,x+8);i++,a+=da,b+=db){
              const u=Math.max(0,Math.min(w-1.001,i+a)),v=Math.max(0,Math.min(h-1.001,j+b));
              const t=(v|0)*w+(u|0),r=((u%1)*256)|0,s=((v%1)*256)|0;

              dst[j*w+i]=mix(mix(src[t],src[t+1],r),mix(src[t+w],src[t+w+1],r),s);
            }
          }
        }
        ctx.putImageData(buffer,0,0);out.drawImage(temp,0,0);
      }
    }
    let raf=0,time=0,last=0,start=0,count=0,stopped=false;
    function tick(now){
      raf=0;if(stopped||paused())return;
      try{
        if(!last||now-last>=1000/state.sceneFps-1){
          if(last)time+=Math.min(.16,(now-last)/1000);
          draw(time);last=now;count++;
          if(!start){start=now;count=0}
          if(now-start>=1500){api.stats?.(count*1000/(now-start));count=0;start=now}
        }
        raf=requestAnimationFrame(tick);
      }catch(e){stopped=true;api.error?.(e.message)}
    }
    const api={width,height,resize(){},sync(){if(raf)cancelAnimationFrame(raf);last=start=count=0;if(!stopped&&!paused())raf=requestAnimationFrame(tick)},
      dispose(){stopped=true;cancelAnimationFrame(raf);temp.width=1;layers.length=0}};
    draw(0);return api;
  }
  return {open};
})();
